'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Radio,
  Shield,
  Users,
  Waypoints,
} from 'lucide-react'
import { formatGroupMemberLabel } from '@/lib/channels/group-labels'
import { ActionButton } from '@/components/ui/busy-control'
import { OtpInput } from '@/components/ui/otp-input'
import { PhoneInput } from '@/components/ui/phone-input'
import { GroupSearchSelect } from '@/components/wizard/group-search-select'
import { canAdvanceWizard, stepAfterChannel } from '@/lib/listeners/wizard-nav'
import type { Channel, ChannelGroup, ConnectionStatus, ListenerWizardDraft, WizardStep } from '@/lib/schemas'

type TelegramAuthPhase = 'phone' | 'code' | 'password'

const STEPS: WizardStep[] = ['channel', 'connect', 'group', 'targeting', 'review']

type Envelope<T> = { success: boolean; data: T | null; error: string | null }

async function readEnvelope<T>(response: Response): Promise<T> {
  const payload: unknown = await response.json()
  if (typeof payload !== 'object' || payload === null || !('success' in payload)) {
    throw new Error('Unexpected response')
  }
  const envelope = payload as Envelope<T>
  if (!envelope.success || envelope.data === null) {
    throw new Error(envelope.error ?? 'Request failed')
  }
  return envelope.data
}

export function ListenerWizard() {
  const router = useRouter()
  const [draft, setDraft] = useState<ListenerWizardDraft | null>(null)
  const [status, setStatus] = useState<ConnectionStatus>('disconnected')
  const [webhookUrl, setWebhookUrl] = useState<string | null>(null)
  const [groups, setGroups] = useState<ChannelGroup[]>([])
  const [groupsLoading, setGroupsLoading] = useState(false)
  const [memberCountBusy, setMemberCountBusy] = useState(false)
  const [targetingBusy, setTargetingBusy] = useState(false)
  const [targetingPreview, setTargetingPreview] = useState<{
    name: string
    offer: string
    customerProblem: string
    decisionMakers: string[]
    painTriggers: string[]
    exclusions: string[]
    notes: string
  } | null>(null)
  const [projectSummary, setProjectSummary] = useState<{
    offer: string
    customerProblem: string
    geography: string[]
    decisionMakers: string[]
    painTriggers: string[]
    exclusions: string[]
  } | null>(null)
  const [phone, setPhone] = useState('')
  const [phoneValid, setPhoneValid] = useState(false)
  const [loginCode, setLoginCode] = useState('')
  const [loginPassword, setLoginPassword] = useState('')
  const [showLoginPassword, setShowLoginPassword] = useState(false)
  const [tgPhase, setTgPhase] = useState<TelegramAuthPhase>('phone')
  const [connectionId, setConnectionId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [statusHint, setStatusHint] = useState<string | null>(null)

  useEffect(() => {
    void (async () => {
      try {
        const next = await readEnvelope<ListenerWizardDraft>(await fetch('/api/listeners/wizard'))
        setDraft(next)
        if (next.connectionId) setConnectionId(next.connectionId)
        if (next.channel) {
          const live = await readEnvelope<{ status: ConnectionStatus; webhookUrl?: string | null }>(
            await fetch(`/api/channels/${next.channel}`),
          )
          setStatus(live.status)
          if (live.webhookUrl) setWebhookUrl(live.webhookUrl)
          if (next.channel === 'telegram' && live.status === 'pending' && next.connectionId) {
            setTgPhase('code')
            setStatusHint('Enter the login code Telegram sent you to finish connecting.')
          }
        }
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Could not load wizard')
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  async function persist(next: ListenerWizardDraft) {
    setDraft(next)
    return readEnvelope<ListenerWizardDraft>(
      await fetch('/api/listeners/wizard', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          step: next.step,
          channel: next.channel,
          connectionId: next.connectionId,
          groupId: next.groupId,
          groupName: next.groupName,
          targetingScopeId: next.targetingScopeId,
          inheritProjectTargeting: next.inheritProjectTargeting,
          purposePrompt: next.purposePrompt ?? '',
          avoidAdmins: next.avoidAdmins ?? true,
          name: next.name,
        }),
      }),
    )
  }

  async function fillTargetingFromProject(): Promise<ListenerWizardDraft | null> {
    if (!draft) return null
    const purpose = (draft.purposePrompt ?? '').trim()
    if (purpose.length < 3) {
      setError('Describe this listener’s purpose first (e.g. fleet operators, or riders).')
      return null
    }
    setTargetingBusy(true)
    setError(null)
    try {
      const result = await readEnvelope<{
        scope: { id: string; name: string }
        specialized: {
          name: string
          offer: string
          customerProblem: string
          decisionMakers: string[]
          painTriggers: string[]
          negativeExclusions: string[]
          notes: string
        }
        projectSummary: {
          offer: string
          customerProblem: string
          geography: string[]
          decisionMakers: string[]
          painTriggers: string[]
          exclusions: string[]
        }
        notes: string
      }>(
        await fetch('/api/listeners/wizard/targeting', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            purposePrompt: purpose,
            avoidAdmins: draft.avoidAdmins ?? true,
            groupName: draft.groupName,
          }),
        }),
      )
      setProjectSummary(result.projectSummary)
      setTargetingPreview({
        name: result.specialized.name,
        offer: result.specialized.offer,
        customerProblem: result.specialized.customerProblem,
        decisionMakers: result.specialized.decisionMakers,
        painTriggers: result.specialized.painTriggers,
        exclusions: result.specialized.negativeExclusions,
        notes: result.notes,
      })
      const next: ListenerWizardDraft = {
        ...draft,
        inheritProjectTargeting: true,
        targetingScopeId: result.scope.id,
        name: draft.name || result.specialized.name || draft.groupName || '',
      }
      setDraft(next)
      return next
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not fill targeting')
      return null
    } finally {
      setTargetingBusy(false)
    }
  }

  async function peekStatus(channel: Channel) {
    setStatusHint(`Checking ${channel === 'telegram' ? 'Telegram' : 'WhatsApp'} account…`)
    try {
      const live = await readEnvelope<{ status: ConnectionStatus; webhookUrl?: string | null }>(
        await fetch(`/api/channels/${channel}`),
      )
      setStatus(live.status)
      if (live.webhookUrl) setWebhookUrl(live.webhookUrl)
      setStatusHint(
        live.status === 'connected'
          ? channel === 'whatsapp'
            ? 'Wasender session is already live. Next goes straight to groups.'
            : 'Account is already connected. Next will skip login.'
          : channel === 'whatsapp'
            ? 'Wasender session isn’t connected yet. Finish QR in Wasender, then Next.'
            : 'Account isn’t connected yet. Next will open login.',
      )
    } catch {
      setStatusHint('Could not check the account yet — you can still continue.')
    }
  }

  function selectChannel(channel: Channel) {
    setError(null)
    setStatusHint(null)
    setDraft((current) => (current ? { ...current, channel } : current))
    void peekStatus(channel)
  }

  async function goBack() {
    if (!draft) return
    const stepIndex = STEPS.indexOf(draft.step)
    const previous = STEPS[Math.max(stepIndex - 1, 0)] ?? 'channel'
    setBusy(true)
    setError(null)
    try {
      await persist({ ...draft, step: previous })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not go back')
    } finally {
      setBusy(false)
    }
  }

  async function goNext() {
    if (!draft) return
    if (!canAdvanceWizard(draft.step, draft)) return
    setBusy(true)
    setError(null)
    try {
      if (draft.step === 'channel' && draft.channel) {
        const live = await readEnvelope<{ status: ConnectionStatus; webhookUrl?: string | null }>(
          await fetch(`/api/channels/${draft.channel}`),
        )
        setStatus(live.status)
        if (live.webhookUrl) setWebhookUrl(live.webhookUrl)
        await persist({ ...draft, channel: draft.channel, step: stepAfterChannel(live.status) })
        return
      }
      if (draft.step === 'group') {
        await persist({ ...draft, step: 'targeting' })
        return
      }
      if (draft.step === 'targeting') {
        // Always materialize custom targeting from the purpose essay before review.
        let nextDraft = draft
        if ((draft.purposePrompt ?? '').trim().length >= 3) {
          const filled = await fillTargetingFromProject()
          if (!filled) return
          nextDraft = filled
        }
        await persist({ ...nextDraft, step: 'review' })
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not continue')
    } finally {
      setBusy(false)
    }
  }

  async function connect() {
    if (!draft?.channel) return
    setBusy(true)
    setError(null)
    try {
      if (draft.channel === 'whatsapp' && status === 'connected') {
        await persist({ ...draft, step: 'group' })
        return
      }

      if (draft.channel === 'whatsapp') {
        const started = await readEnvelope<{ connectionId: string; status: ConnectionStatus }>(
          await fetch(`/api/channels/${draft.channel}/connect`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'start' }),
          }),
        )
        const done = await readEnvelope<{ status: ConnectionStatus; hint?: string }>(
          await fetch(`/api/channels/${draft.channel}/connect`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'continue', connectionId: started.connectionId }),
          }),
        )
        setStatus(done.status)
        setStatusHint(done.hint ?? null)
        await persist({ ...draft, connectionId: started.connectionId, step: 'group' })
        return
      }

      // Telegram: staged phone → code → optional 2FA (never auto-continue without a code).
      if (tgPhase === 'phone') {
        if (!phoneValid || !/^\+\d{8,15}$/.test(phone.trim())) {
          throw new Error('Enter a valid phone number with country code.')
        }
        const started = await readEnvelope<{
          connectionId: string
          status: ConnectionStatus
          hint?: string
          needsCode?: boolean
        }>(
          await fetch('/api/channels/telegram/connect', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'start', phone: phone.trim() }),
          }),
        )
        setConnectionId(started.connectionId)
        setStatus(started.status)
        setStatusHint(started.hint ?? 'Enter the login code Telegram sent you.')
        setTgPhase('code')
        setLoginCode('')
        await persist({ ...draft, connectionId: started.connectionId, step: 'connect' })
        return
      }

      const activeConnectionId = connectionId || draft.connectionId
      if (!activeConnectionId) {
        throw new Error('Missing connection. Go back and enter your phone again.')
      }

      if (tgPhase === 'code' && loginCode.trim().length < 3) {
        throw new Error('Enter the login code from Telegram.')
      }
      if (tgPhase === 'password' && loginPassword.length < 1) {
        throw new Error('Enter your Telegram 2FA password.')
      }

      const done = await readEnvelope<{
        status: ConnectionStatus
        hint?: string
        needsCode?: boolean
        needsPassword?: boolean
      }>(
        await fetch('/api/channels/telegram/connect', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'continue',
            connectionId: activeConnectionId,
            ...(tgPhase === 'code' ? { code: loginCode.trim() } : {}),
            // Do not trim — cloud passwords may include spaces.
            ...(tgPhase === 'password' ? { password: loginPassword } : {}),
          }),
        }),
      )

      setStatus(done.status)
      setStatusHint(done.hint ?? null)

      if (done.needsPassword) {
        setTgPhase('password')
        setLoginPassword('')
        // Soft failures (wrong 2FA) come back as needsPassword + hint, not HTTP 400.
        if (done.hint && /password|2FA/i.test(done.hint) && !/Code accepted/i.test(done.hint)) {
          setError(done.hint)
        } else {
          setError(null)
        }
        return
      }
      if (done.needsCode) {
        setTgPhase('code')
        return
      }
      if (done.status === 'connected') {
        setTgPhase('phone')
        setError(null)
        await persist({ ...draft, connectionId: activeConnectionId, step: 'group' })
        return
      }
      throw new Error(done.hint || 'Still waiting on Telegram. Try the code again.')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not connect')
    } finally {
      setBusy(false)
    }
  }

  async function selectGroup(group: ChannelGroup) {
    if (!draft?.channel) return
    setDraft({
      ...draft,
      groupId: group.id,
      groupName: group.name,
      name: group.name,
    })
    setMemberCountBusy(true)
    try {
      const detail = await readEnvelope<{ memberCount: number }>(
        await fetch(`/api/channels/${draft.channel}/groups/${encodeURIComponent(group.id)}`),
      )
      // Only apply a real positive recount — never wipe a good list count with 0/negatives.
      if (typeof detail.memberCount === 'number' && detail.memberCount > 0) {
        setGroups((current) =>
          current.map((row) =>
            row.id === group.id ? { ...row, memberCount: detail.memberCount } : row,
          ),
        )
      }
    } catch {
      // Count is optional — group selection still stands.
    } finally {
      setMemberCountBusy(false)
    }
  }

  useEffect(() => {
    if (draft?.step !== 'group' || !draft.channel) return
    let cancelled = false
    setGroupsLoading(true)
    void (async () => {
      try {
        const next = await readEnvelope<ChannelGroup[]>(await fetch(`/api/channels/${draft.channel}/groups`))
        if (!cancelled) setGroups(next)
      } catch (caught: unknown) {
        if (!cancelled) setError(caught instanceof Error ? caught.message : 'Could not list groups')
      } finally {
        if (!cancelled) setGroupsLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [draft?.step, draft?.channel])

  async function launch() {
    if (!draft) return
    setBusy(true)
    setError(null)
    try {
      await persist({ ...draft, step: 'review', name: draft.name || draft.groupName || 'Listener' })
      const listener = await readEnvelope<{ slug: string }>(
        await fetch('/api/listeners/wizard/launch', { method: 'POST' }),
      )
      router.push(`/listen/${listener.slug}`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not launch')
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-svh items-center justify-center">
        <Loader2 className="animate-spin text-[var(--muted)]" />
      </div>
    )
  }

  if (!draft) {
    return (
      <div className="flex min-h-svh items-center justify-center p-6 text-sm text-[var(--muted)]">
        {error ?? 'Wizard unavailable. Generate a workspace first.'}
      </div>
    )
  }

  const stepIndex = STEPS.indexOf(draft.step)
  const showNext = draft.step !== 'connect' && draft.step !== 'review'
  const nextDisabled = busy || !canAdvanceWizard(draft.step, draft)

  return (
    <div className="wizard-scene relative min-h-svh overflow-hidden bg-[#0b0b0e] text-white">
      <div className="wizard-orb wizard-orb-a" />
      <div className="wizard-orb wizard-orb-b" />
      <div className="wizard-grid" />

      <header className="relative z-10 flex items-center justify-between px-6 py-5">
        <button
          type="button"
          onClick={() => router.push('/dashboard')}
          className="flex items-center gap-2 text-xs font-semibold text-white/60 hover:text-white"
        >
          <ArrowLeft size={14} /> Back
        </button>
        <p className="text-[11px] uppercase tracking-[0.24em] text-white/50">New listener</p>
        <span className="text-[11px] text-white/40">
          {stepIndex + 1} / {STEPS.length}
        </span>
      </header>

      <div className="relative z-10 mx-auto flex max-w-5xl flex-col px-6 pb-16">
        <ol className="mb-10 flex gap-2">
          {STEPS.map((step, index) => (
            <li
              key={step}
              className={`h-1 flex-1 rounded-full ${index <= stepIndex ? 'bg-[#ffc93c]' : 'bg-white/10'}`}
            />
          ))}
        </ol>

        <div className="wizard-stage">
          <section className="wizard-card">
            {draft.step === 'channel' ? (
              <StepShell
                icon={<Radio size={18} />}
                title="Which channel should listen?"
                copy="Pick WhatsApp or Telegram, then continue. We won’t jump ahead until you hit Next."
              >
                <div className="grid gap-3 md:grid-cols-2">
                  <ChannelPick
                    active={draft.channel === 'whatsapp'}
                    title="WhatsApp"
                    hint="Wassender session"
                    onClick={() => selectChannel('whatsapp')}
                  />
                  <ChannelPick
                    active={draft.channel === 'telegram'}
                    title="Telegram"
                    hint="Your account via teleproto"
                    onClick={() => selectChannel('telegram')}
                  />
                </div>
                {draft.channel ? (
                  <p className="mt-4 text-xs text-white/55">
                    {draft.channel === 'telegram' ? 'Telegram' : 'WhatsApp'} selected.
                    {statusHint ? ` ${statusHint}` : ' Click Next when you’re ready.'}
                  </p>
                ) : (
                  <p className="mt-4 text-xs text-white/40">Select a channel to enable Next.</p>
                )}
              </StepShell>
            ) : null}

            {draft.step === 'connect' ? (
              <StepShell
                icon={<Shield size={18} />}
                title={
                  draft.channel === 'whatsapp' && status === 'connected'
                    ? 'WhatsApp session is live'
                    : 'Connect the account'
                }
                copy={
                  status === 'connected'
                    ? draft.channel === 'whatsapp'
                      ? 'Your Wasender session is already connected. Continue to pick the group to listen in.'
                      : 'This channel is already live.'
                    : draft.channel === 'telegram'
                      ? 'Log in with the same Telegram account you use in the group. Not a bot — bots cannot cold-DM.'
                      : 'Finish linking in Wasender if the session still needs a QR, then continue. We never blast the group.'
                }
              >
                {draft.channel === 'whatsapp' ? (
                  <div className="mb-4 rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-white/40">
                      Wasender webhook URL
                    </p>
                    <p className="mt-1 break-all text-xs text-white/80">
                      {webhookUrl ?? 'https://YOUR_PUBLIC_DOMAIN/api/webhooks/whatsapp'}
                    </p>
                    <p className="mt-2 text-[11px] text-white/45">
                      Already set in Wasender? You’re good. Otherwise paste this under session → Webhooks
                      and keep WASSENDER_WEBHOOK_SECRET in sync.
                    </p>
                  </div>
                ) : null}
                {draft.channel === 'telegram' && status !== 'connected' ? (
                  <div className="mb-4 max-w-sm space-y-3">
                    {tgPhase === 'phone' ? (
                      <PhoneInput
                        value={phone}
                        disabled={busy}
                        onChange={(next, meta) => {
                          setPhone(next)
                          setPhoneValid(meta.valid)
                        }}
                      />
                    ) : null}
                    {tgPhase === 'code' ? (
                      <div className="space-y-3">
                        {statusHint ? (
                          <p className="text-[12px] leading-relaxed text-white/55">{statusHint}</p>
                        ) : null}
                        <OtpInput
                          value={loginCode}
                          length={5}
                          disabled={busy}
                          autoFocus
                          onChange={setLoginCode}
                        />
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              setTgPhase('phone')
                              setLoginCode('')
                              setStatusHint('Change the number and request a new code.')
                            }}
                            className="text-[11px] text-white/45 underline-offset-2 hover:text-white hover:underline"
                          >
                            Use a different number
                          </button>
                          <span className="text-[11px] text-white/30">
                            {loginCode.length}/5
                          </span>
                        </div>
                      </div>
                    ) : null}
                    {tgPhase === 'password' ? (
                      <div>
                        {statusHint && !error ? (
                          <p className="mb-3 text-[12px] leading-relaxed text-white/55">{statusHint}</p>
                        ) : null}
                        <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wide text-white/40">
                          2FA password
                        </label>
                        <div className="relative">
                          <input
                            type={showLoginPassword ? 'text' : 'password'}
                            value={loginPassword}
                            onChange={(event) => {
                              setLoginPassword(event.target.value)
                              if (error) setError(null)
                            }}
                            autoComplete="current-password"
                            autoFocus
                            placeholder="Telegram cloud password"
                            disabled={busy}
                            className="w-full rounded-2xl border border-white/10 bg-white/5 py-3 pl-4 pr-12 text-sm outline-none"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setShowLoginPassword((current) => !current)}
                            aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-white/40 transition hover:bg-white/5 hover:text-white disabled:opacity-50"
                          >
                            {showLoginPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                          </button>
                        </div>
                        <p className="mt-2 text-[11px] leading-relaxed text-white/35">
                          This is your Two-Step Verification password — not the login code.
                        </p>
                      </div>
                    ) : null}
                    {tgPhase === 'phone' && statusHint ? (
                      <p className="text-[12px] leading-relaxed text-white/55">{statusHint}</p>
                    ) : null}
                  </div>
                ) : null}
                {error ? (
                  <p className="mb-4 max-w-sm text-[12px] leading-relaxed text-red-300/90">{error}</p>
                ) : null}
                <ActionButton
                  busy={busy}
                  disabled={
                    draft.channel === 'telegram' &&
                    status !== 'connected' &&
                    ((tgPhase === 'phone' && !phoneValid) ||
                      (tgPhase === 'code' && loginCode.trim().length < 5) ||
                      (tgPhase === 'password' && loginPassword.length < 1))
                  }
                  onClick={() => void connect()}
                  className="rounded-full bg-[#ffc93c] px-5 py-2.5 text-sm font-bold text-[#111114] disabled:opacity-40"
                >
                  {busy
                    ? tgPhase === 'phone'
                      ? 'Sending code…'
                      : 'Verifying…'
                    : status === 'connected'
                      ? 'Continue to groups'
                      : tgPhase === 'password'
                        ? 'Confirm 2FA'
                        : tgPhase === 'code'
                          ? 'Verify code'
                          : 'Send login code'}
                </ActionButton>
              </StepShell>
            ) : null}

            {draft.step === 'group' ? (
              <StepShell
                icon={<Users size={18} />}
                title="Attach a group"
                copy="Search the groups this account already belongs to. Select one, then Next. You’re a guest — don’t pitch the room."
              >
                {groups.length === 0 && !groupsLoading ? (
                  <p className="text-sm text-white/60">
                    {draft.channel === 'telegram'
                      ? 'No groups returned yet. Confirm this Telegram account is in the group, then refresh this step.'
                      : 'No groups returned yet. Confirm the Wasender session is connected, then refresh this step.'}
                  </p>
                ) : (
                  <GroupSearchSelect
                    groups={groups}
                    value={draft.groupId}
                    loading={groupsLoading}
                    onSelect={(group) => void selectGroup(group)}
                    memberCountLabel={(group) =>
                      formatGroupMemberLabel({
                        memberCount: group.memberCount,
                        isAdmin: group.isAdmin,
                        busy: draft.groupId === group.id && memberCountBusy,
                      })
                    }
                  />
                )}
                {draft.groupName ? (
                  <p className="mt-4 text-xs text-white/55">
                    “{draft.groupName}” selected
                    {memberCountBusy
                      ? ' — loading member count…'
                      : (() => {
                          const count = groups.find((group) => group.id === draft.groupId)
                            ?.memberCount
                          return typeof count === 'number' && count > 0 ? ` · ${count} members` : ''
                        })()}
                    . Click Next to set targeting.
                  </p>
                ) : null}
              </StepShell>
            ) : null}

            {draft.step === 'targeting' ? (
              <StepShell
                icon={<Waypoints size={18} />}
                title="Listener purpose"
                copy="Project docs stay the full picture. Describe what THIS listener watches for — e.g. fleet owners vs riders in the same group — and we’ll fill targeting inside that envelope."
              >
                <div className="space-y-4">
                  <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-white/40">
                      Project base (always on)
                    </p>
                    <p className="mt-1 text-xs text-white/65">
                      Workspace ICP, offer, and exclusions stay authoritative. Purpose only narrows
                      focus — it can’t invent a different product story.
                    </p>
                    {projectSummary ? (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {[
                          ...projectSummary.decisionMakers.slice(0, 4),
                          ...projectSummary.painTriggers.slice(0, 3),
                        ].map((chip) => (
                          <span
                            key={chip}
                            className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] text-white/70"
                          >
                            {chip}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>

                  <label className="block">
                    <span className="text-[11px] font-semibold text-white/50">
                      What is this listener for?
                    </span>
                    <textarea
                      value={draft.purposePrompt ?? ''}
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          inheritProjectTargeting: true,
                          purposePrompt: event.target.value,
                        })
                      }
                      rows={4}
                      placeholder="Example: Focus on fleet / dispatch operators who complain about missed drop-offs — not individual riders."
                      className="mt-2 w-full resize-none rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm outline-none placeholder:text-white/30"
                    />
                  </label>

                  <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3">
                    <span>
                      <span className="block text-sm font-bold text-white">Avoid group admins</span>
                      <span className="mt-0.5 block text-[11px] text-white/45">
                        Never reach out to or score admins as leads for this listener.
                      </span>
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={draft.avoidAdmins ?? true}
                      onClick={() =>
                        setDraft({ ...draft, avoidAdmins: !(draft.avoidAdmins ?? true) })
                      }
                      className={`relative h-7 w-12 shrink-0 rounded-full transition ${
                        draft.avoidAdmins ?? true ? 'bg-[#ffc93c]' : 'bg-white/15'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 size-6 rounded-full bg-[#111114] transition ${
                          draft.avoidAdmins ?? true ? 'left-5' : 'left-0.5'
                        }`}
                      />
                    </button>
                  </label>

                  <ActionButton
                    busy={targetingBusy}
                    onClick={() => void fillTargetingFromProject()}
                    className="rounded-full border border-[#ffc93c]/40 bg-[#ffc93c]/10 px-5 py-2.5 text-sm font-bold text-[#ffc93c]"
                  >
                    {targetingBusy ? 'Filling from project…' : 'Fill from project + purpose'}
                  </ActionButton>

                  {targetingPreview ? (
                    <div className="rounded-2xl border border-[#ffc93c]/25 bg-[#ffc93c]/5 px-4 py-3">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-[#ffc93c]/80">
                        Listener overlay ready
                      </p>
                      <p className="mt-1 text-sm font-bold text-white">{targetingPreview.name}</p>
                      {targetingPreview.offer ? (
                        <p className="mt-1 text-xs text-white/70">{targetingPreview.offer}</p>
                      ) : null}
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {targetingPreview.decisionMakers.slice(0, 6).map((chip) => (
                          <span
                            key={`buyer-${chip}`}
                            className="rounded-full border border-white/10 bg-black/20 px-2.5 py-1 text-[10px] text-white/75"
                          >
                            {chip}
                          </span>
                        ))}
                        {targetingPreview.exclusions.slice(0, 4).map((chip) => (
                          <span
                            key={`ex-${chip}`}
                            className="rounded-full border border-red-400/20 bg-red-400/10 px-2.5 py-1 text-[10px] text-red-200/80"
                          >
                            skip: {chip}
                          </span>
                        ))}
                      </div>
                      {targetingPreview.notes ? (
                        <p className="mt-2 text-[11px] text-white/45">{targetingPreview.notes}</p>
                      ) : null}
                    </div>
                  ) : (
                    <p className="text-[11px] text-white/40">
                      Tip: same group can have multiple listeners — one for fleet, one for riders —
                      each with its own purpose on top of the same project docs.
                    </p>
                  )}
                </div>
              </StepShell>
            ) : null}

            {draft.step === 'review' ? (
              <StepShell
                icon={<Check size={18} />}
                title="Launch this listener"
                copy="We only listen in the group — never post. Outreach is 1:1 after a real pain signal."
              >
                <dl className="space-y-2 text-sm text-white/80">
                  <div className="flex justify-between gap-4">
                    <dt className="text-white/40">Channel</dt>
                    <dd className="capitalize">{draft.channel}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-white/40">Group</dt>
                    <dd>{draft.groupName}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-white/40">Purpose</dt>
                    <dd className="text-right">{draft.purposePrompt || 'Project defaults'}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-white/40">Admins</dt>
                    <dd>{draft.avoidAdmins ?? true ? 'Avoid' : 'Allowed'}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-white/40">In-group</dt>
                    <dd>Listen only</dd>
                  </div>
                </dl>
                <input
                  value={draft.name}
                  onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                  className="mt-4 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm outline-none"
                  placeholder="Listener name"
                />
                <ActionButton
                  busy={busy}
                  onClick={() => void launch()}
                  className="mt-4 rounded-full bg-[#ffc93c] px-5 py-2.5 text-sm font-bold text-[#111114]"
                >
                  {busy ? 'Launching…' : 'Launch listener'}
                </ActionButton>
              </StepShell>
            ) : null}
          </section>
        </div>

        {error && draft.step !== 'connect' ? (
          <p className="mt-6 text-sm text-red-300">{error}</p>
        ) : null}

        <div className="mt-8 flex items-center justify-between gap-3">
          {draft.step !== 'channel' ? (
            <ActionButton
              onClick={() => void goBack()}
              disabled={busy}
              className="inline-flex items-center gap-2 text-xs text-white/50 hover:text-white"
            >
              <ArrowRight className="rotate-180" size={14} /> Previous
            </ActionButton>
          ) : (
            <span />
          )}
          {showNext ? (
            <ActionButton
              busy={busy}
              disabled={nextDisabled}
              onClick={() => void goNext()}
              className="rounded-full bg-[#ffc93c] px-5 py-2.5 text-sm font-bold text-[#111114] disabled:opacity-40"
            >
              {busy ? 'Saving…' : 'Next'}
              {busy ? null : <ArrowRight size={14} />}
            </ActionButton>
          ) : null}
        </div>
      </div>
    </div>
  )
}

function StepShell({
  icon,
  title,
  copy,
  children,
}: {
  icon: React.ReactNode
  title: string
  copy: string
  children: React.ReactNode
}) {
  return (
    <div>
      <div className="mb-5 flex size-10 items-center justify-center rounded-2xl bg-[#ffc93c] text-[#111114]">
        {icon}
      </div>
      <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-2 max-w-xl text-sm text-white/55">{copy}</p>
      <div className="mt-8">{children}</div>
    </div>
  )
}

function ChannelPick({
  active,
  title,
  hint,
  onClick,
}: {
  active: boolean
  title: string
  hint: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`relative z-10 rounded-3xl border p-5 text-left transition ${
        active ? 'border-[#ffc93c] bg-[#ffc93c]/10 shadow-[0_20px_60px_rgba(255,201,60,0.12)]' : 'border-white/10 bg-white/5 hover:border-white/25'
      }`}
    >
      <p className="text-base font-bold">{title}</p>
      <p className="mt-1 text-xs text-white/50">{hint}</p>
    </button>
  )
}
