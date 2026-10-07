import { getEnv } from '@/lib/env'
import { DEFAULT_MODEL_ID } from '@/lib/ai/models'
import { createId } from '@/lib/ids'
import { crawlUrlSchema } from '@/lib/crawl/detect'
import { attachOpenedPages, docsFromParsedPages, docsInsights } from '@/lib/onboarding/extract'
import type { OnboardingEvent } from '@/lib/onboarding/events'
import { researchProductDocs, synthesizeSalesEnablement } from '@/lib/onboarding/researcher'
import { pathnameLabel, SiteResearchSession } from '@/lib/onboarding/site-session'
import { createWorkspace, saveTargetingScope, saveWorkspace, saveWorkspaceSchedule } from '@/lib/repos'
import { buildWindowsFromGeographies } from '@/lib/schedule/geography-windows'
import { nowIso, type Workspace } from '@/lib/schemas'

function createEventPump() {
  const queue: OnboardingEvent[] = []
  let notify: (() => void) | null = null
  let closed = false
  return {
    emit(event: OnboardingEvent) {
      queue.push(event)
      notify?.()
    },
    close() {
      closed = true
      notify?.()
    },
    async *read() {
      while (!closed || queue.length > 0) {
        const next = queue.shift()
        if (next) {
          yield next
          continue
        }
        if (closed) return
        await new Promise<void>((resolve) => {
          notify = resolve
        })
      }
    },
  }
}

export async function* generateWorkspaceFromUrl(
  userId: string,
  rawUrl: string,
): AsyncGenerator<OnboardingEvent> {
  const parsedUrl = crawlUrlSchema.safeParse(rawUrl)
  if (!parsedUrl.success) {
    yield { kind: 'error', message: 'Enter a valid http(s) website URL.' }
    return
  }
  const startUrl = parsedUrl.data
  const pump = createEventPump()
  const work = (async () => {
    try {
      pump.emit({
        kind: 'queued',
        message:
          'Analyst queued — homepage, then sitemap/nav catalog, then a gap loop (search → open → note → next gap).',
      })
      const env = getEnv()
      const session = new SiteResearchSession({ startUrl, maxPages: env.CRAWL_MAX_PAGES })
      pump.emit({
        kind: 'fetching',
        url: startUrl,
        pagesRead: 0,
        message: `Opening ${pathnameLabel(startUrl)}…`,
      })
      const home = await session.open(startUrl)
      if (!home.ok) {
        pump.emit({
          kind: 'error',
          message: homepageFailureMessage(home.message),
        })
        return
      }
      pump.emit({
        kind: 'page',
        url: home.card.url,
        title: home.card.title || pathnameLabel(home.card.url),
        snippet: home.card.description || home.card.copy.slice(0, 180),
        jsShell: home.card.jsShell,
        message: home.card.jsShell
          ? `Thin homepage — using meta tags and JSON-LD.`
          : `Read ${home.card.title || pathnameLabel(home.card.url)}`,
      })
      let docs = docsFromParsedPages(startUrl, session.pages())
      for (const insight of docsInsights(docs)) {
        pump.emit({ kind: 'insight', label: insight.label, value: insight.value })
      }
      docs = await researchProductDocs(session, docs, pump.emit)
      docs = await synthesizeSalesEnablement(docs, pump.emit)
      docs = attachOpenedPages(docs, session.pages())
      for (const insight of docsInsights(docs)) {
        pump.emit({ kind: 'insight', label: insight.label, value: insight.value })
      }
      const name = docs.company.name.value || new URL(startUrl).hostname
      const workspace = await createWorkspace({
        ownerUserId: userId,
        name,
        websiteUrl: startUrl,
        defaultModelId: DEFAULT_MODEL_ID,
        docs,
      })
      await saveTargetingScope({
        id: createId('tgt'),
        workspaceId: workspace.id,
        name: 'Project defaults',
        isDefault: true,
        bookingLink: docs.commercial.calendarLink.value,
        offer: docs.positioning.oneLiner.value || docs.company.description.value,
        customerProblem: docs.positioning.problem.value,
        exampleClients: docs.positioning.exampleClients,
        positiveCriteria: docs.icp.painTriggers,
        geography: {
          selected: docs.icp.geographies,
          description: docs.company.location.value,
          suggestions: docs.icp.geographies,
        },
        companySize: {
          selected: docs.icp.companySize.value ? [docs.icp.companySize.value] : [],
          description: docs.icp.companySize.value,
          suggestions: [],
        },
        decisionMakers: {
          selected: docs.icp.decisionMakers,
          description: '',
          suggestions: docs.icp.decisionMakers,
        },
        painTriggers: {
          selected: docs.icp.painTriggers,
          description: docs.positioning.problem.value,
          suggestions: docs.icp.painTriggers,
        },
        negativeExclusions: {
          selected: docs.icp.exclusions,
          description: docs.positioning.whoItsNotFor.value,
          suggestions: docs.icp.exclusions,
        },
      })
      const geoLabels = [
        ...docs.icp.geographies,
        ...docs.company.markets,
        docs.company.location.value,
      ].filter(Boolean)
      await saveWorkspaceSchedule({
        workspaceId: workspace.id,
        windows: buildWindowsFromGeographies(geoLabels),
        staggerMinutes: 8,
        quietFollowUpDays: 5,
        maxFollowUps: 2,
        updatedAt: nowIso(),
      })
      const ready: Workspace = { ...workspace, status: 'needs_review' }
      await saveWorkspace(ready)
      pump.emit({
        kind: 'workspace',
        workspaceId: ready.id,
        slug: ready.slug,
        message: `Created workspace “${ready.name}”.`,
      })
      pump.emit({
        kind: 'done',
        message: 'Brief is ready. Review the trail, then open Docs to correct anything the site never stated.',
      })
    } catch (error) {
      pump.emit({
        kind: 'error',
        message: error instanceof Error ? error.message : 'Onboarding failed.',
      })
    } finally {
      pump.close()
    }
  })()
  for await (const event of pump.read()) {
    yield event
  }
  await work
}

function homepageFailureMessage(raw: string): string {
  const tip = ' No workspace was created — fix the URL and try again.'
  if (/blocked|403|401|login|bots/i.test(raw)) {
    return `${raw}${tip} Public marketing sites work best.`
  }
  if (/404|410|nothing found|moved/i.test(raw)) {
    return `${raw}${tip}`
  }
  if (/slow|timeout|too long/i.test(raw)) {
    return `${raw}${tip}`
  }
  if (/ssl|tls|certificate/i.test(raw)) {
    return `${raw}${tip}`
  }
  return `${raw}${tip}`
}
