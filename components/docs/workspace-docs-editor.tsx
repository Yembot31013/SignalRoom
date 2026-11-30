'use client'

import { useState } from 'react'
import {
  Calendar,
  Check,
  ExternalLink,
  FileText,
  Globe,
  MapPin,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react'
import { DocsVideosSection } from '@/components/docs/docs-videos-section'
import { LearningsPanel } from '@/components/docs/learnings-panel'
import { WorkspaceModelPicker } from '@/components/docs/workspace-model-picker'
import { ActionButton } from '@/components/ui/busy-control'
import type { FilledField, ProjectDocs, ProofClaim, ProofClaimStatus } from '@/lib/schemas'

export function WorkspaceDocsEditor({
  initial,
  workspaceId,
  defaultModelId,
}: {
  initial: ProjectDocs
  workspaceId: string
  defaultModelId?: string | null
}) {
  const [docs, setDocs] = useState(initial)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function save() {
    setBusy(true)
    setError(null)
    try {
      const payloadDocs: ProjectDocs = {
        ...docs,
        product: {
          ...docs.product,
          proofClaims: (docs.product.proofClaims ?? []).filter((row) => row.claim.trim().length > 0),
        },
      }
      const response = await fetch('/api/workspace/docs', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payloadDocs),
      })
      const payload: unknown = await response.json()
      if (typeof payload !== 'object' || payload === null || !('success' in payload) || !payload.success) {
        const message =
          payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string'
            ? payload.error
            : 'Could not save docs.'
        throw new Error(message)
      }
      setSaved(true)
      setTimeout(() => setSaved(false), 2200)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save docs.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-[960px] space-y-8">
      <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] pb-6">
        <div>
          <p className="status-label text-[10px] text-[var(--muted)]">Setup / Knowledge Hub</p>
          <h1 className="mt-1 text-2xl font-black tracking-tight">Project docs</h1>
          <p className="mt-1 text-xs text-[var(--muted)]">
            Everything a new hire — and the agent — needs before sitting in a group.
          </p>
          <p className="mt-2 inline-flex rounded-full bg-[#ffc93c]/20 px-2.5 py-1 text-[10px] font-bold">
            AI-filled · review empty fields
          </p>
        </div>
        <ActionButton
          type="button"
          onClick={() => void save()}
          busy={busy}
          className="rounded-full bg-[var(--ink)] px-4 py-2 text-xs font-black text-white dark:bg-white dark:text-[#111114]"
        >
          {saved ? <Check size={13} /> : busy ? null : <Save size={13} />}
          {saved ? 'Saved' : busy ? 'Saving…' : 'Save changes'}
        </ActionButton>
      </div>
      {error ? <p className="text-xs text-red-600">{error}</p> : null}

      <Section title="Company" copy="Who you are on paper.">
        <div className="rounded-2xl border border-[var(--border)] bg-white p-6 dark:bg-[#161619]">
          <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
            <Globe size={12} /> {docs.company.website.value}
            {docs.company.location.value ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#f4eee3] px-2 py-0.5 dark:bg-[#202026]">
                <MapPin size={10} /> {docs.company.location.value}
              </span>
            ) : null}
          </div>
          <Field
            label="Brand name"
            field={docs.company.name}
            onChange={(value) =>
              setDocs({ ...docs, company: { ...docs.company, name: { ...docs.company.name, value, source: 'user' } } })
            }
          />
          <Field
            label="Legal name"
            field={docs.company.legalName}
            onChange={(value) =>
              setDocs({
                ...docs,
                company: { ...docs.company, legalName: { ...docs.company.legalName, value, source: 'user' } },
              })
            }
          />
          <Field
            label="Tagline"
            field={docs.company.tagline}
            onChange={(value) =>
              setDocs({
                ...docs,
                company: { ...docs.company, tagline: { ...docs.company.tagline, value, source: 'user' } },
              })
            }
          />
          <Field
            label="Industry"
            field={docs.company.industry}
            onChange={(value) =>
              setDocs({
                ...docs,
                company: { ...docs.company, industry: { ...docs.company.industry, value, source: 'user' } },
              })
            }
          />
          <Field
            label="Location"
            field={docs.company.location}
            onChange={(value) =>
              setDocs({
                ...docs,
                company: { ...docs.company, location: { ...docs.company.location, value, source: 'user' } },
              })
            }
          />
          <Field
            label="Founded"
            field={docs.company.founded}
            onChange={(value) =>
              setDocs({
                ...docs,
                company: { ...docs.company, founded: { ...docs.company.founded, value, source: 'user' } },
              })
            }
          />
          <Area
            label="About"
            field={docs.company.description}
            onChange={(value) =>
              setDocs({
                ...docs,
                company: { ...docs.company, description: { ...docs.company.description, value, source: 'user' } },
              })
            }
          />
          <Area
            label="Team"
            field={docs.company.team}
            onChange={(value) =>
              setDocs({ ...docs, company: { ...docs.company, team: { ...docs.company.team, value, source: 'user' } } })
            }
          />
          <Field
            label="Contact email"
            field={docs.company.contactEmail}
            onChange={(value) =>
              setDocs({
                ...docs,
                company: { ...docs.company, contactEmail: { ...docs.company.contactEmail, value, source: 'user' } },
              })
            }
          />
          <ChipList
            label="Markets"
            values={docs.company.markets}
            onChange={(markets) => setDocs({ ...docs, company: { ...docs.company, markets } })}
          />
          <ChipList
            label="Competitors"
            values={docs.company.competitors}
            onChange={(competitors) => setDocs({ ...docs, company: { ...docs.company, competitors } })}
          />
          <ChipList
            label="Socials"
            values={docs.company.socials}
            onChange={(socials) => setDocs({ ...docs, company: { ...docs.company, socials } })}
          />
        </div>
      </Section>

      <Section title="Positioning" copy="What a salesperson would say after week one.">
        <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-white p-6 dark:bg-[#161619]">
          <Field
            label="Category"
            field={docs.positioning.category}
            onChange={(value) =>
              setDocs({
                ...docs,
                positioning: { ...docs.positioning, category: { ...docs.positioning.category, value, source: 'user' } },
              })
            }
          />
          <Area
            label="One-liner"
            field={docs.positioning.oneLiner}
            onChange={(value) =>
              setDocs({
                ...docs,
                positioning: { ...docs.positioning, oneLiner: { ...docs.positioning.oneLiner, value, source: 'user' } },
              })
            }
          />
          <Area
            label="Customer problem"
            field={docs.positioning.problem}
            onChange={(value) =>
              setDocs({
                ...docs,
                positioning: { ...docs.positioning, problem: { ...docs.positioning.problem, value, source: 'user' } },
              })
            }
          />
          <Area
            label="Solution"
            field={docs.positioning.solution}
            onChange={(value) =>
              setDocs({
                ...docs,
                positioning: { ...docs.positioning, solution: { ...docs.positioning.solution, value, source: 'user' } },
              })
            }
          />
          <Area
            label="Outcomes"
            field={docs.positioning.outcomes}
            onChange={(value) =>
              setDocs({
                ...docs,
                positioning: { ...docs.positioning, outcomes: { ...docs.positioning.outcomes, value, source: 'user' } },
              })
            }
          />
          <Area
            label="Who it's for"
            field={docs.positioning.whoItsFor}
            onChange={(value) =>
              setDocs({
                ...docs,
                positioning: { ...docs.positioning, whoItsFor: { ...docs.positioning.whoItsFor, value, source: 'user' } },
              })
            }
          />
          <Area
            label="Who it's not for"
            field={docs.positioning.whoItsNotFor}
            onChange={(value) =>
              setDocs({
                ...docs,
                positioning: {
                  ...docs.positioning,
                  whoItsNotFor: { ...docs.positioning.whoItsNotFor, value, source: 'user' },
                },
              })
            }
          />
          <ChipList
            label="Example clients"
            values={docs.positioning.exampleClients}
            onChange={(exampleClients) => setDocs({ ...docs, positioning: { ...docs.positioning, exampleClients } })}
          />
        </div>
      </Section>

      <Section title="Ideal customer" copy="Who to listen for — and who to skip.">
        <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-white p-6 dark:bg-[#161619]">
          <ChipList
            label="Industries"
            values={docs.icp.industries}
            onChange={(industries) => setDocs({ ...docs, icp: { ...docs.icp, industries } })}
          />
          <Field
            label="Company size"
            field={docs.icp.companySize}
            onChange={(value) =>
              setDocs({ ...docs, icp: { ...docs.icp, companySize: { ...docs.icp.companySize, value, source: 'user' } } })
            }
          />
          <ChipList
            label="Decision makers"
            values={docs.icp.decisionMakers}
            onChange={(decisionMakers) => setDocs({ ...docs, icp: { ...docs.icp, decisionMakers } })}
          />
          <ChipList
            label="Geographies"
            values={docs.icp.geographies}
            onChange={(geographies) => setDocs({ ...docs, icp: { ...docs.icp, geographies } })}
          />
          <ChipList
            label="Jobs to be done"
            values={docs.icp.jobsToBeDone}
            onChange={(jobsToBeDone) => setDocs({ ...docs, icp: { ...docs.icp, jobsToBeDone } })}
          />
          <ChipList
            label="Pain triggers"
            values={docs.icp.painTriggers}
            onChange={(painTriggers) => setDocs({ ...docs, icp: { ...docs.icp, painTriggers } })}
          />
          <ChipList
            label="Current alternatives"
            values={docs.icp.currentAlternatives}
            onChange={(currentAlternatives) => setDocs({ ...docs, icp: { ...docs.icp, currentAlternatives } })}
          />
          <Area
            label="Qualify if"
            field={docs.icp.qualificationNotes}
            onChange={(value) =>
              setDocs({
                ...docs,
                icp: { ...docs.icp, qualificationNotes: { ...docs.icp.qualificationNotes, value, source: 'user' } },
              })
            }
          />
          <ChipList
            label="Exclusions"
            values={docs.icp.exclusions}
            onChange={(exclusions) => setDocs({ ...docs, icp: { ...docs.icp, exclusions } })}
          />
        </div>
      </Section>

      <Section title="Commercial" copy="What to say when they ask about money or a demo — 1:1 only.">
        <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-white p-6 dark:bg-[#161619]">
          <div className="rounded-xl border border-[#f5dda6] bg-[#fffbf2] p-4 dark:border-[#423419] dark:bg-[#1b1710]">
            <label className="flex items-center gap-2 text-xs font-black">
              <Calendar size={14} /> Booking link
            </label>
            <div className="mt-2 flex gap-2">
              <input
                value={docs.commercial.calendarLink.value}
                onChange={(event) =>
                  setDocs({
                    ...docs,
                    commercial: {
                      ...docs.commercial,
                      calendarLink: { value: event.target.value, source: 'user' },
                    },
                  })
                }
                className="flex-1 rounded-lg border border-[#ecd291] bg-white px-3 py-2 font-mono text-xs outline-none dark:bg-[#141416]"
              />
              {docs.commercial.calendarLink.value ? (
                <a
                  href={docs.commercial.calendarLink.value}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border px-3 text-xs"
                >
                  <ExternalLink size={12} /> Test
                </a>
              ) : null}
            </div>
          </div>
          <DocsVideosSection workspaceId={workspaceId} docs={docs} onChange={setDocs} />
          <Area
            label="Pricing"
            field={docs.commercial.pricing}
            onChange={(value) =>
              setDocs({
                ...docs,
                commercial: { ...docs.commercial, pricing: { ...docs.commercial.pricing, value, source: 'user' } },
              })
            }
          />
          <Area
            label="Packaging"
            field={docs.commercial.packaging}
            onChange={(value) =>
              setDocs({
                ...docs,
                commercial: { ...docs.commercial, packaging: { ...docs.commercial.packaging, value, source: 'user' } },
              })
            }
          />
          <Field
            label="Typical deal"
            field={docs.commercial.typicalDeal}
            onChange={(value) =>
              setDocs({
                ...docs,
                commercial: { ...docs.commercial, typicalDeal: { ...docs.commercial.typicalDeal, value, source: 'user' } },
              })
            }
          />
          <Field
            label="Sales cycle"
            field={docs.commercial.salesCycle}
            onChange={(value) =>
              setDocs({
                ...docs,
                commercial: { ...docs.commercial, salesCycle: { ...docs.commercial.salesCycle, value, source: 'user' } },
              })
            }
          />
          <Field
            label="Time to value"
            field={docs.commercial.timeToValue}
            onChange={(value) =>
              setDocs({
                ...docs,
                commercial: {
                  ...docs.commercial,
                  timeToValue: { ...docs.commercial.timeToValue, value, source: 'user' },
                },
              })
            }
          />
        </div>
      </Section>

      <Section title="Product" copy="How it works, what it cannot do, and proof.">
        <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-white p-6 dark:bg-[#161619]">
          <Area
            label="How it works"
            field={docs.product.howItWorks}
            onChange={(value) =>
              setDocs({
                ...docs,
                product: { ...docs.product, howItWorks: { ...docs.product.howItWorks, value, source: 'user' } },
              })
            }
          />
          <Area
            label="Capabilities"
            field={docs.product.capabilities}
            onChange={(value) =>
              setDocs({
                ...docs,
                product: { ...docs.product, capabilities: { ...docs.product.capabilities, value, source: 'user' } },
              })
            }
          />
          <Area
            label="Use cases"
            field={docs.product.useCases}
            onChange={(value) =>
              setDocs({
                ...docs,
                product: { ...docs.product, useCases: { ...docs.product.useCases, value, source: 'user' } },
              })
            }
          />
          <Area
            label="Integrations"
            field={docs.product.integrations}
            onChange={(value) =>
              setDocs({
                ...docs,
                product: { ...docs.product, integrations: { ...docs.product.integrations, value, source: 'user' } },
              })
            }
          />
          <Area
            label="Proof"
            field={docs.product.proof}
            onChange={(value) =>
              setDocs({ ...docs, product: { ...docs.product, proof: { ...docs.product.proof, value, source: 'user' } } })
            }
          />
          <ProofClaimsEditor
            claims={docs.product.proofClaims ?? []}
            onChange={(proofClaims) =>
              setDocs({ ...docs, product: { ...docs.product, proofClaims } })
            }
          />
          <Area
            label="Differentiator"
            field={docs.product.differentiator}
            onChange={(value) =>
              setDocs({
                ...docs,
                product: {
                  ...docs.product,
                  differentiator: { ...docs.product.differentiator, value, source: 'user' },
                },
              })
            }
          />
          <Area
            label="Limitations"
            field={docs.product.limitations}
            onChange={(value) =>
              setDocs({
                ...docs,
                product: { ...docs.product, limitations: { ...docs.product.limitations, value, source: 'user' } },
              })
            }
          />
          <Area
            label="Security & compliance"
            field={docs.product.security}
            onChange={(value) =>
              setDocs({
                ...docs,
                product: { ...docs.product, security: { ...docs.product.security, value, source: 'user' } },
              })
            }
          />
        </div>
      </Section>

      <Section title="Voice & rules" copy="How to talk — especially inside someone else’s group.">
        <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-white p-6 dark:bg-[#161619]">
          <Field
            label="Tone"
            field={docs.voice.tone}
            onChange={(value) =>
              setDocs({ ...docs, voice: { ...docs.voice, tone: { ...docs.voice.tone, value, source: 'user' } } })
            }
          />
          <ChipList
            label="Languages"
            values={docs.voice.languages}
            onChange={(languages) => setDocs({ ...docs, voice: { ...docs.voice, languages } })}
          />
          <Area
            label="Objections"
            field={docs.voice.objections}
            onChange={(value) =>
              setDocs({
                ...docs,
                voice: { ...docs.voice, objections: { ...docs.voice.objections, value, source: 'user' } },
              })
            }
          />
          <Area
            label="Forbidden claims"
            field={docs.voice.forbiddenClaims}
            onChange={(value) =>
              setDocs({
                ...docs,
                voice: {
                  ...docs.voice,
                  forbiddenClaims: { ...docs.voice.forbiddenClaims, value, source: 'user' },
                },
              })
            }
          />
          <Area
            label="In-group rule"
            field={docs.voice.inGroupRule}
            onChange={(value) =>
              setDocs({
                ...docs,
                voice: { ...docs.voice, inGroupRule: { ...docs.voice.inGroupRule, value, source: 'user' } },
              })
            }
          />
          <Area
            label="Insight hook (soft Challenger)"
            field={docs.voice.insightHook ?? { value: '', source: 'user' }}
            onChange={(value) =>
              setDocs({
                ...docs,
                voice: {
                  ...docs.voice,
                  insightHook: {
                    ...(docs.voice.insightHook ?? { value: '', source: 'user' }),
                    value,
                    source: 'user',
                  },
                },
              })
            }
          />
          <ChipList
            label="Do say"
            values={docs.voice.doSay}
            onChange={(doSay) => setDocs({ ...docs, voice: { ...docs.voice, doSay } })}
          />
          <ChipList
            label="Never say"
            values={docs.voice.dontSay}
            onChange={(dontSay) => setDocs({ ...docs, voice: { ...docs.voice, dontSay } })}
          />
        </div>
      </Section>

      <Section title="Outreach playbook" copy="How a new hire actually works a group without getting kicked.">
        <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-white p-6 dark:bg-[#161619]">
          <label className="flex items-start gap-2 text-xs text-[var(--ink)] dark:text-[#f0f0f2]">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={Boolean(docs.playbook.softChallengerEnabled)}
              onChange={(event) =>
                setDocs({
                  ...docs,
                  playbook: {
                    ...docs.playbook,
                    softChallengerEnabled: event.target.checked,
                  },
                })
              }
            />
            <span>
              <span className="font-semibold">Soft Challenger (opt-in)</span>
              <span className="mt-0.5 block text-[11px] text-[var(--muted)]">
                When on, drafts may use the Insight hook as one soft reframe — never hard take-control.
              </span>
            </span>
          </label>
          <Area
            label="First DM"
            field={docs.playbook.firstDmApproach}
            onChange={(value) =>
              setDocs({
                ...docs,
                playbook: {
                  ...docs.playbook,
                  firstDmApproach: { ...docs.playbook.firstDmApproach, value, source: 'user' },
                },
              })
            }
          />
          <ChipList
            label="Qualifying questions"
            values={docs.playbook.qualifyingQuestions}
            onChange={(qualifyingQuestions) => setDocs({ ...docs, playbook: { ...docs.playbook, qualifyingQuestions } })}
          />
          <Area
            label="Handoff when"
            field={docs.playbook.handoffWhen}
            onChange={(value) =>
              setDocs({
                ...docs,
                playbook: { ...docs.playbook, handoffWhen: { ...docs.playbook.handoffWhen, value, source: 'user' } },
              })
            }
          />
          <Area
            label="Success looks like"
            field={docs.playbook.successLooksLike}
            onChange={(value) =>
              setDocs({
                ...docs,
                playbook: {
                  ...docs.playbook,
                  successLooksLike: { ...docs.playbook.successLooksLike, value, source: 'user' },
                },
              })
            }
          />
          <ChipList
            label="Never do"
            values={docs.playbook.neverDo}
            onChange={(neverDo) => setDocs({ ...docs, playbook: { ...docs.playbook, neverDo } })}
          />
        </div>
      </Section>

      <Section
        title="AI model"
        copy="Workspace default for agent chat, Mind evaluation, and drafts. Add multiple API keys in env to unlock more choices."
      >
        <WorkspaceModelPicker initialModelId={defaultModelId} />
      </Section>

      <Section
        title="Learnings"
        copy="Operator corrections the agent stores and follows — grows smarter without re-prompting every time."
      >
        <LearningsPanel />
      </Section>

      <Section title="FAQ" copy="Answers a new hire should not have to guess.">
        <FaqList
          items={docs.faq}
          onChange={(faq) => setDocs({ ...docs, faq })}
        />
      </Section>

      <Section title="Crawled pages" copy="Open the source page the brief pulled from.">
        <div className="space-y-2">
          {docs.documents.length === 0 ? (
            <p className="text-xs text-[var(--muted)]">No crawled pages yet.</p>
          ) : null}
          {docs.documents.map((doc) => {
            const href = doc.sourceUrl || doc.blobUrl
            return (
              <div
                key={doc.id}
                className="flex items-start gap-3 rounded-xl border border-[var(--border)] bg-white p-4 dark:bg-[#161619]"
              >
                <FileText size={16} className="mt-0.5 shrink-0 text-[var(--muted)]" />
                <div className="min-w-0 flex-1">
                  {href ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group inline-flex max-w-full items-center gap-1.5 text-xs font-black text-[var(--ink)] underline-offset-2 hover:underline dark:text-white"
                    >
                      <span className="truncate">{doc.title}</span>
                      <ExternalLink size={11} className="shrink-0 opacity-60 group-hover:opacity-100" />
                    </a>
                  ) : (
                    <p className="text-xs font-black">{doc.title}</p>
                  )}
                  <p className="mt-1 text-xs text-[var(--muted)]">{doc.summary}</p>
                  {doc.sourceUrl ? (
                    <p className="mt-1 truncate text-[10px] text-[var(--muted)]">{doc.sourceUrl}</p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setDocs({ ...docs, documents: docs.documents.filter((item) => item.id !== doc.id) })
                  }
                  className="text-[var(--muted)] hover:text-red-600"
                  aria-label={`Remove ${doc.title}`}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            )
          })}
        </div>
      </Section>
    </div>
  )
}

function Section({ title, copy, children }: { title: string; copy: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-sm font-black">{title}</h2>
        <p className="text-xs text-[var(--muted)]">{copy}</p>
      </div>
      {children}
    </section>
  )
}

function Source({ source }: { source: FilledField['source'] }) {
  return (
    <span className="status-label text-[9px] text-[var(--muted)]">
      {source === 'ai' ? 'AI-filled' : source === 'crawl' ? 'From site' : 'Edited'}
    </span>
  )
}

function Field({
  label,
  field,
  onChange,
}: {
  label: string
  field: FilledField
  onChange: (value: string) => void
}) {
  return (
    <label className="mt-3 block">
      <span className="mb-1 flex items-center justify-between text-xs font-bold">
        {label} <Source source={field.source} />
      </span>
      <input
        value={field.value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-xs outline-none"
      />
    </label>
  )
}

function Area({
  label,
  field,
  onChange,
}: {
  label: string
  field: FilledField
  onChange: (value: string) => void
}) {
  return (
    <label className="mt-3 block">
      <span className="mb-1 flex items-center justify-between text-xs font-bold">
        {label} <Source source={field.source} />
      </span>
      <textarea
        value={field.value}
        onChange={(event) => onChange(event.target.value)}
        rows={3}
        className="w-full resize-none rounded-lg border border-[var(--border)] bg-transparent p-3 text-xs outline-none"
      />
    </label>
  )
}

function ChipList({
  label,
  values,
  onChange,
}: {
  label: string
  values: string[]
  onChange: (values: string[]) => void
}) {
  const [draft, setDraft] = useState('')
  return (
    <div className="mt-3">
      <p className="mb-2 text-xs font-bold">{label}</p>
      <div className="flex flex-wrap gap-1.5">
        {values.map((value) => (
          <span
            key={value}
            className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] px-3 py-1 text-xs"
          >
            {value}
            <button type="button" onClick={() => onChange(values.filter((item) => item !== value))}>
              <X size={10} />
            </button>
          </span>
        ))}
        <form
          onSubmit={(event) => {
            event.preventDefault()
            const next = draft.trim()
            if (!next || values.includes(next)) return
            onChange([...values, next])
            setDraft('')
          }}
          className="flex items-center gap-1"
        >
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Add"
            className="w-28 rounded-full border border-dashed border-[var(--border)] px-2 py-1 text-xs outline-none"
          />
          <button type="submit" className="text-[var(--muted)]">
            <Plus size={12} />
          </button>
        </form>
      </div>
    </div>
  )
}

function FaqList({
  items,
  onChange,
}: {
  items: ProjectDocs['faq']
  onChange: (items: ProjectDocs['faq']) => void
}) {
  return (
    <div className="space-y-2 rounded-2xl border border-[var(--border)] bg-white p-6 dark:bg-[#161619]">
      {items.map((item, index) => (
        <div key={`${item.question}-${index}`} className="rounded-xl border border-[var(--border)] p-3">
          <div className="flex items-start justify-between gap-2">
            <input
              value={item.question}
              onChange={(event) => {
                const next = items.map((faq, faqIndex) =>
                  faqIndex === index ? { ...faq, question: event.target.value } : faq,
                )
                onChange(next)
              }}
              placeholder="Question"
              className="w-full bg-transparent text-xs font-bold outline-none"
            />
            <button
              type="button"
              onClick={() => onChange(items.filter((_, faqIndex) => faqIndex !== index))}
              className="text-[var(--muted)] hover:text-red-600"
            >
              <Trash2 size={13} />
            </button>
          </div>
          <textarea
            value={item.answer}
            onChange={(event) => {
              const next = items.map((faq, faqIndex) =>
                faqIndex === index ? { ...faq, answer: event.target.value } : faq,
              )
              onChange(next)
            }}
            rows={2}
            placeholder="Answer"
            className="mt-2 w-full resize-none bg-transparent text-xs outline-none"
          />
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...items, { question: '', answer: '' }])}
        className="inline-flex items-center gap-1 text-xs text-[var(--muted)]"
      >
        <Plus size={12} /> Add FAQ
      </button>
    </div>
  )
}

const PROOF_STATUSES: ProofClaimStatus[] = ['Verified', 'Inferred', 'Unknown']

function ProofClaimsEditor({
  claims,
  onChange,
}: {
  claims: ProofClaim[]
  onChange: (claims: ProofClaim[]) => void
}) {
  return (
    <div className="space-y-2">
      <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--muted)]">
        Proof claims (Sales OS)
      </p>
      <p className="text-[11px] text-[var(--muted)]">
        Only Verified claims may be stated as fact in drafts. Inferred/Unknown stay out of outbound copy.
      </p>
      {claims.map((row, index) => (
        <div
          key={`${row.claim}-${index}`}
          className="flex flex-wrap items-start gap-2 rounded-xl border border-[var(--border)] p-2.5 dark:border-[#2a2a32]"
        >
          <select
            value={row.status}
            onChange={(event) => {
              const status = event.target.value as ProofClaimStatus
              onChange(claims.map((claim, i) => (i === index ? { ...claim, status } : claim)))
            }}
            className="rounded-lg border border-[var(--border)] bg-transparent px-2 py-1 text-[11px] dark:border-[#333]"
          >
            {PROOF_STATUSES.map((status) => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
          <input
            value={row.claim}
            onChange={(event) => {
              onChange(
                claims.map((claim, i) =>
                  i === index ? { ...claim, claim: event.target.value } : claim,
                ),
              )
            }}
            placeholder="Claim the agent may cite if Verified"
            className="min-w-[12rem] flex-1 bg-transparent text-xs outline-none"
          />
          <button
            type="button"
            onClick={() => onChange(claims.filter((_, i) => i !== index))}
            className="text-[var(--muted)] hover:text-red-600"
            title="Remove claim"
          >
            <Trash2 size={13} />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...claims, { claim: '', status: 'Unknown' }])}
        className="inline-flex items-center gap-1 text-xs text-[var(--muted)]"
      >
        <Plus size={12} /> Add proof claim
      </button>
    </div>
  )
}
