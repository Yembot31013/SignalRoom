'use client'

import { useState, type ReactNode } from 'react'
import Link from 'next/link'
import {
  Briefcase,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Info,
  Link2,
  MapPin,
  ShieldAlert,
  Sparkles,
  Target,
  Users,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import {
  ChipEditor,
  CriteriaEditor,
  SectionNote,
  SectionShell,
  TextSectionBody,
  toSafeHttpUrl,
  useTransientFlag,
  type ChipTone,
} from '@/components/listen/targeting-brief-parts'
import { readApiEnvelope } from '@/lib/http/envelope'
import {
  buildTargetingScope,
  countSectionModes,
  deriveSectionModes,
  setAllSectionModes,
  toBriefValues,
  type BriefValues,
  type SectionMode,
  type SectionModes,
  type TargetingBriefSource,
  type TargetingSectionKey,
} from '@/lib/listeners/targeting-brief'

const SECTION_META: Record<TargetingSectionKey, { title: string; icon: LucideIcon; iconClassName: string }> = {
  bookingLink: { title: 'Demo Booking Link', icon: Calendar, iconClassName: 'text-[#c2410c] dark:text-[#fb923c]' },
  offer: { title: 'Your Offer', icon: Target, iconClassName: 'text-[#855400] dark:text-[#fcd34d]' },
  customerProblem: { title: 'Customer Problem', icon: Info, iconClassName: 'text-[#855400] dark:text-[#fcd34d]' },
  geography: { title: 'Target Geographies', icon: MapPin, iconClassName: 'text-[#c2410c] dark:text-[#fb923c]' },
  companySize: { title: 'Fleet Scale & Size', icon: Building2, iconClassName: 'text-[#0277bd] dark:text-[#38bdf8]' },
  decisionMakers: { title: 'Decision-Maker Titles', icon: Users, iconClassName: 'text-[#673ab7] dark:text-[#a78bfa]' },
  painTriggers: { title: 'Pain Triggers & Keywords', icon: Zap, iconClassName: 'text-[#f59e0b] dark:text-[#fbbf24]' },
  negativeExclusions: {
    title: 'Negative Exclusions',
    icon: ShieldAlert,
    iconClassName: 'text-[#e11d48] dark:text-[#f43f5e]',
  },
  positiveCriteria: {
    title: 'Positive Criteria',
    icon: CheckCircle2,
    iconClassName: 'text-[#1e7e34] dark:text-[#4ade80]',
  },
  exampleClients: { title: 'Example Clients', icon: Briefcase, iconClassName: 'text-[#855400] dark:text-[#fcd34d]' },
}

type ChipSectionKey = Extract<
  TargetingSectionKey,
  'geography' | 'companySize' | 'decisionMakers' | 'painTriggers' | 'negativeExclusions' | 'exampleClients'
>

const CHIP_SECTIONS: Record<ChipSectionKey, { tone: ChipTone; placeholder: string }> = {
  geography: { tone: 'orange', placeholder: 'e.g. Lekki Phase 1' },
  companySize: { tone: 'sky', placeholder: 'e.g. 5–20 dispatchers' },
  decisionMakers: { tone: 'violet', placeholder: 'e.g. Operations Director' },
  painTriggers: { tone: 'amber', placeholder: 'e.g. Lost waybills' },
  negativeExclusions: { tone: 'rose', placeholder: 'e.g. Exclude job hunters' },
  exampleClients: { tone: 'orange', placeholder: 'e.g. Chowdeck' },
}

const HEADER_BUTTON_CLASS =
  'rounded-lg border border-[var(--border)] bg-[#fffdf8] px-2 py-1 text-[10px] font-bold text-[var(--muted)] shadow-2xs transition hover:bg-white hover:text-[var(--ink)] dark:border-[#2a2a30] dark:bg-[#1f1f26] dark:text-[#8c8c9a] dark:hover:bg-[#282832] dark:hover:text-white'

const SMALL_ACTION_CLASS =
  'rounded-md border border-[var(--border)] bg-white px-2 py-1 text-[10px] font-bold text-[var(--muted)] shadow-2xs hover:text-[var(--ink)] dark:border-[#2a2a30] dark:bg-[#202026] dark:text-[#8c8c9a] dark:hover:text-white'

export function ListenerTargetingBrief({
  listenerName,
  project,
  listener,
  targetingScopeId,
  workspaceId,
  onSaved,
}: {
  listenerName: string
  project: TargetingBriefSource | null
  listener: TargetingBriefSource | null
  /** When set (with `workspaceId`), Save & Attune persists via `PUT /api/targeting`. */
  targetingScopeId?: string
  workspaceId?: string
  onSaved?: () => void
}) {
  const [projectValues] = useState<BriefValues>(() => toBriefValues(project))
  const [custom, setCustom] = useState<BriefValues>(() => toBriefValues(listener ?? project))
  const [sectionModes, setSectionModes] = useState<SectionModes>(() =>
    deriveSectionModes(toBriefValues(project), toBriefValues(listener)),
  )
  const [purpose, setPurpose] = useState(() => listener?.purpose?.trim() ?? '')
  const [copied, flashCopied] = useTransientFlag(2000)
  const [saved, flashSaved] = useTransientFlag(2500)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const { custom: customCount, project: projectCount } = countSectionModes(sectionModes)

  const setMode = (key: TargetingSectionKey, mode: SectionMode) =>
    setSectionModes((previous) => ({ ...previous, [key]: mode }))

  const setCustomValue = <K extends TargetingSectionKey>(key: K, value: BriefValues[K]) =>
    setCustom((previous) => ({ ...previous, [key]: value }))

  async function handleCopyLink(url: string) {
    if (!url) return
    try {
      await navigator.clipboard.writeText(url)
      setError(null)
      flashCopied()
    } catch {
      setError('Could not copy the link. Copy it manually instead.')
    }
  }

  async function handleSave() {
    setError(null)
    if (targetingScopeId && workspaceId) {
      setSaving(true)
      try {
        const scope = buildTargetingScope({
          scopeId: targetingScopeId,
          workspaceId,
          listenerName,
          modes: sectionModes,
          project,
          listener,
          custom,
          purpose,
        })
        const response = await fetch('/api/targeting', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(scope),
        })
        const envelope = readApiEnvelope(await response.json())
        if (!envelope?.success) {
          throw new Error(envelope?.error ?? 'Could not save targeting.')
        }
        onSaved?.()
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Could not save targeting.')
        return
      } finally {
        setSaving(false)
      }
    }
    flashSaved()
  }

  function renderChipSection(
    key: ChipSectionKey,
    notes?: { custom?: ReactNode; project?: ReactNode; always?: ReactNode },
  ) {
    const meta = SECTION_META[key]
    const config = CHIP_SECTIONS[key]
    const mode = sectionModes[key]
    const isCustom = mode === 'custom'
    return (
      <SectionShell
        title={meta.title}
        icon={meta.icon}
        iconClassName={meta.iconClassName}
        mode={mode}
        onModeChange={(next) => setMode(key, next)}
      >
        <ChipEditor
          values={isCustom ? custom[key] : projectValues[key]}
          editable={isCustom}
          onChange={(values) => setCustomValue(key, values)}
          tone={config.tone}
          placeholder={config.placeholder}
          addLabel={`Add ${meta.title.toLowerCase()}`}
        />
        {isCustom && notes?.custom ? <SectionNote>{notes.custom}</SectionNote> : null}
        {!isCustom && notes?.project ? <SectionNote italic>{notes.project}</SectionNote> : null}
        {notes?.always ? <SectionNote>{notes.always}</SectionNote> : null}
      </SectionShell>
    )
  }

  function renderBookingLinkSection() {
    const meta = SECTION_META.bookingLink
    const mode = sectionModes.bookingLink
    const isCustom = mode === 'custom'
    const link = isCustom ? custom.bookingLink : projectValues.bookingLink
    const safeUrl = toSafeHttpUrl(link)
    return (
      <SectionShell
        title={meta.title}
        icon={meta.icon}
        iconClassName={meta.iconClassName}
        mode={mode}
        onModeChange={(next) => setMode('bookingLink', next)}
      >
        {isCustom ? (
          <div className="space-y-2 pt-1">
            <div className="flex items-center gap-2 rounded-xl border border-[#f5dda6] bg-[#fffdf9] p-2 focus-within:border-[var(--ink)] dark:border-[#4a3915] dark:bg-[#1c1710] dark:focus-within:border-zinc-400">
              <Link2 size={13} className="shrink-0 text-[#c2410c] dark:text-[#fb923c]" />
              <input
                value={custom.bookingLink}
                onChange={(event) => setCustomValue('bookingLink', event.target.value)}
                placeholder="e.g. https://cal.com/kilobusiness/lagos-demo"
                aria-label="Custom demo booking link"
                className="min-w-0 flex-1 bg-transparent font-mono text-xs text-[var(--ink)] outline-none dark:text-white"
              />
              <button
                type="button"
                onClick={() => handleCopyLink(custom.bookingLink)}
                disabled={!custom.bookingLink}
                className={`flex items-center gap-1 disabled:opacity-50 ${SMALL_ACTION_CLASS}`}
                title="Copy Link"
              >
                {copied ? <Check size={11} className="text-green-600 dark:text-green-400" /> : <Copy size={11} />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
              {safeUrl ? (
                <a
                  href={safeUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1 rounded-md bg-[#fff4df] px-2 py-1 text-[10px] font-bold text-[#805307] hover:bg-[#ffecc4] dark:bg-[#2c200c] dark:text-[#fcd34d] dark:hover:bg-[#382b12]"
                  title="Test Link"
                >
                  <ExternalLink size={11} />
                  <span>Test</span>
                </a>
              ) : null}
            </div>
            <SectionNote>
              Custom calendar booking link for {listenerName}. Automatically inserted into AI outreach messages when
              leads qualify.
            </SectionNote>
          </div>
        ) : (
          <div className="space-y-1 pt-1">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[#fbf9f4] p-2 dark:border-[#26262b] dark:bg-[#121215]">
              <div className="flex min-w-0 items-center gap-2">
                <Link2 size={13} className="shrink-0 text-[var(--muted)] dark:text-[#8c8c9a]" />
                <span className="truncate font-mono text-xs text-[#524b42] dark:text-zinc-300">
                  {link || <span className="italic text-[var(--muted)]">Not set in project defaults</span>}
                </span>
              </div>
              {link ? (
                <div className="flex shrink-0 items-center gap-1">
                  <button type="button" onClick={() => handleCopyLink(link)} className={SMALL_ACTION_CLASS}>
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                  {safeUrl ? (
                    <a href={safeUrl} target="_blank" rel="noreferrer" className={SMALL_ACTION_CLASS}>
                      Test ↗
                    </a>
                  ) : null}
                </div>
              ) : null}
            </div>
            <SectionNote italic>
              Using Project Default link. Switch to &apos;Custom&apos; above to assign a dedicated calendar or UTM link
              for this group.
            </SectionNote>
          </div>
        )}
      </SectionShell>
    )
  }

  function renderTextSection(
    key: 'offer' | 'customerProblem',
    rows: number,
    customHint: string,
    projectHint: string,
  ) {
    const meta = SECTION_META[key]
    return (
      <SectionShell
        title={meta.title}
        icon={meta.icon}
        iconClassName={meta.iconClassName}
        mode={sectionModes[key]}
        onModeChange={(next) => setMode(key, next)}
      >
        <TextSectionBody
          mode={sectionModes[key]}
          projectValue={projectValues[key]}
          value={custom[key]}
          onChange={(value) => setCustomValue(key, value)}
          rows={rows}
          label={`Custom ${meta.title.toLowerCase()}`}
          customHint={customHint}
          projectHint={projectHint}
        />
      </SectionShell>
    )
  }

  const criteriaMeta = SECTION_META.positiveCriteria

  return (
    <div className="space-y-4">
      <div className="space-y-2.5 border-b border-[var(--border)] pb-3.5 dark:border-[#222226]">
        <div className="flex items-center justify-between">
          <div>
            <span className="status-label text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">
              Targeting Brief &amp; ICP
            </span>
            <h2 className="mt-0.5 text-base font-black text-[var(--ink)] dark:text-white">
              What should we notice?
            </h2>
          </div>
          <Link
            href="/targeting"
            className="flex items-center gap-1 rounded-full border border-[#dec9ab] bg-white px-2.5 py-1 text-[10px] font-extrabold text-[var(--ink)] shadow-2xs transition hover:bg-[#fff9eb] dark:border-[#2a2a30] dark:bg-[#161619] dark:text-white dark:hover:bg-[#1c1c22]"
            title="Open in full Targeting Hub"
          >
            <Target size={11} />
            <span>Targeting Hub</span>
          </Link>
        </div>

        <p className="text-xs leading-relaxed text-[var(--muted)] dark:text-[#8c8c9a]">
          Qualification parameters for{' '}
          <span className="font-bold text-[var(--ink)] dark:text-white">{listenerName}</span>. Toggle between{' '}
          <span className="font-bold text-[var(--ink)] dark:text-white">🏢 Project Default</span> and{' '}
          <span className="font-bold text-[var(--ink)] dark:text-white">🎯 Custom</span> on each input section to
          manage group targeting.
        </p>
        <div className="rounded-xl border border-[var(--border)] bg-white px-3 py-2.5 dark:border-[#26262b] dark:bg-[#161619]">
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="text-[10px] font-black uppercase tracking-wide text-[var(--muted)]">
              Listener purpose · Custom
            </span>
            <span className="rounded-full bg-[#ffebd9] px-2 py-0.5 text-[9px] font-black text-[#c2410c] dark:bg-[#331c10] dark:text-[#fb923c]">
              Agent uses this
            </span>
          </div>
          <textarea
            value={purpose}
            onChange={(event) => setPurpose(event.target.value)}
            rows={6}
            placeholder="Who this listener should qualify — and who to ignore — in this group."
            className="w-full resize-y rounded-lg border border-[var(--border)] bg-[#fbf9f4] px-2.5 py-2 text-[11px] leading-relaxed text-[var(--ink)] outline-none focus:border-[var(--ink)] dark:border-[#2a2a30] dark:bg-[#121215] dark:text-zinc-200 dark:focus:border-zinc-400"
          />
          <p className="mt-1.5 text-[10px] leading-relaxed text-[var(--muted)] dark:text-[#8c8c9a]">
            Project defaults below stay the product story. This purpose narrows qualification for{' '}
            {listenerName}. Save &amp; Attune to apply.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-white p-2.5 shadow-2xs dark:border-[#26262b] dark:bg-[#161619]">
          <div className="flex items-center gap-1.5 text-[10px] font-black">
            <span className="rounded-full bg-[#ffebd9] px-2 py-0.5 text-[#c2410c] dark:bg-[#331c10] dark:text-[#fb923c]">
              🎯 {customCount} Custom
            </span>
            <span className="rounded-full bg-[#f0ebd9] px-2 py-0.5 text-[var(--muted)] dark:bg-[#242429] dark:text-[#8c8c9a]">
              🏢 {projectCount} Default
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSectionModes(setAllSectionModes('project'))}
              className={HEADER_BUTTON_CLASS}
              title="Set all sections to inherit project defaults"
            >
              Reset All
            </button>
            <button
              type="button"
              onClick={() => setSectionModes(setAllSectionModes('custom'))}
              className={HEADER_BUTTON_CLASS}
              title="Set all sections to custom for this listener"
            >
              Customize All
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="flex items-center gap-1 rounded-lg bg-[var(--ink)] px-2.5 py-1 text-[10px] font-black text-white shadow-xs transition hover:bg-black disabled:opacity-60 dark:bg-white dark:text-[#0c0c0e] dark:hover:bg-zinc-200"
            >
              {saved ? (
                <>
                  <Check size={11} className="text-[#85e396] dark:text-[#10b981]" />
                  <span>Saved!</span>
                </>
              ) : (
                <>
                  <Sparkles size={11} className="text-[#ffd043]" />
                  <span>{saving ? 'Saving…' : 'Save & Attune'}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {error ? (
          <p role="alert" className="text-[11px] font-bold text-red-600 dark:text-red-400">
            {error}
          </p>
        ) : null}
      </div>

      {renderBookingLinkSection()}
      {renderTextSection(
        'offer',
        3,
        `Custom pitch angle used by the AI when engaging leads detected in ${listenerName}.`,
        "Using Project Default offer. Switch to 'Custom' above to tailor the value proposition for this group.",
      )}
      {renderTextSection(
        'customerProblem',
        2,
        `Pain trigger that activates qualification for members of ${listenerName}.`,
        'Using Project Default customer problem.',
      )}
      {renderChipSection('geography', {
        custom: 'AI matches mentions of these cities and operating zones in group messages.',
        project: 'Using Project Default locations.',
      })}
      {renderChipSection('companySize')}
      {renderChipSection('decisionMakers')}
      {renderChipSection('painTriggers')}
      {renderChipSection('negativeExclusions', {
        always: (
          <>
            Profiles matching these rules are marked as{' '}
            <span className="font-semibold text-[#616161] dark:text-[#a1a1aa]">🚫 Excluded</span> in the Member
            Radar.
          </>
        ),
      })}
      <SectionShell
        title={criteriaMeta.title}
        icon={criteriaMeta.icon}
        iconClassName={criteriaMeta.iconClassName}
        mode={sectionModes.positiveCriteria}
        onModeChange={(next) => setMode('positiveCriteria', next)}
      >
        <CriteriaEditor
          values={sectionModes.positiveCriteria === 'custom' ? custom.positiveCriteria : projectValues.positiveCriteria}
          editable={sectionModes.positiveCriteria === 'custom'}
          onChange={(values) => setCustomValue('positiveCriteria', values)}
        />
      </SectionShell>
      {renderChipSection('exampleClients')}
    </div>
  )
}
