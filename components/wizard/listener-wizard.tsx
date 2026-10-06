'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  MessageSquare,
  Radio,
  Shield,
  Users,
  Waypoints,
} from 'lucide-react'
import { ActionButton } from '@/components/ui/busy-control'
import { lintOutreachDraft } from '@/lib/agent/safety-lint'
import { canAdvanceWizard, stepAfterChannel } from '@/lib/listeners/wizard-nav'
import type { Channel, ChannelGroup, ConnectionStatus, ListenerWizardDraft, WizardStep } from '@/lib/schemas'

const STEPS: WizardStep[] = ['channel', 'connect', 'group', 'targeting', 'first-message', 'review']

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
  const [phone, setPhone] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [statusHint, setStatusHint] = useState<string | null>(null)

  useEffect(() => {
    void (async () => {
      try {
        const next = await readEnvelope<ListenerWizardDraft>(await fetch('/api/listeners/wizard'))
        setDraft(next)
        if (next.channel) {
          const live = await readEnvelope<{ status: ConnectionStatus; webhookUrl?: string | null }>(
            await fetch(`/api/channels/${next.channel}`),
          )
          setStatus(live.status)
          if (live.webhookUrl) setWebhookUrl(live.webhookUrl)
        }
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Could not load wizard')
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  const lint = useMemo(
    () => lintOutreachDraft(draft?.firstMessage ?? '', 'group'),
    [draft?.firstMessage],
  )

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
          firstMessage: next.firstMessage,
          name: next.name,
        }),
      }),
    )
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
          ? 'Account is already connected. Next will skip login.'
          : 'Account isn’t connected yet. Next will open login.',
      )
    } catch {
      setStatusHint('Could not check the account yet — you can still continue.')
    }
  }

  function selectChannel(channel: Channel) {
    if (!draft) return
    setError(null)
    setDraft({ ...draft, channel })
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
        await persist({ ...draft, step: 'first-message' })
        return
      }
      if (draft.step === 'first-message') {
        await persist({ ...draft, step: 'review' })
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
      const started = await readEnvelope<{ connectionId: string; status: ConnectionStatus }>(
        await fetch(`/api/channels/${draft.channel}/connect`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'start', phone }),
        }),
      )
      const done = await readEnvelope<{ status: ConnectionStatus }>(
        await fetch(`/api/channels/${draft.channel}/connect`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'continue', connectionId: started.connectionId }),
        }),
      )
      setStatus(done.status)
      await persist({ ...draft, connectionId: started.connectionId, step: 'group' })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not connect')
    } finally {
      setBusy(false)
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
                title="Connect the account"
                copy={
                  status === 'connected'
                    ? 'This channel is already live.'
                    : draft.channel === 'telegram'
                      ? 'Log in with the same Telegram account you use in the group. Not a bot — bots cannot cold-DM.'
                      : 'Use the WhatsApp account that already sits in the community. We’ll never blast the group.'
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
                      Paste this in Wasender → session → Webhook URL. Then copy the webhook secret
                      into WASSENDER_WEBHOOK_SECRET.
                    </p>
                  </div>
                ) : null}
                {draft.channel === 'telegram' && status !== 'connected' ? (
                  <input
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    placeholder="+234…"
                    className="mb-3 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm outline-none"
                  />
                ) : null}
                <ActionButton
                  busy={busy}
                  onClick={() => void connect()}
                  className="rounded-full bg-[#ffc93c] px-5 py-2.5 text-sm font-bold text-[#111114]"
                >
                  {busy ? 'Connecting…' : status === 'connected' ? 'Continue' : 'Connect session'}
                </ActionButton>
              </StepShell>
            ) : null}

            {draft.step === 'group' ? (
              <StepShell
                icon={<Users size={18} />}
                title="Attach a group"
                copy="Only groups this account already belongs to. Select one, then Next. You’re a guest — don’t pitch the room."
              >
                {groupsLoading ? (
                  <p className="flex items-center gap-2 text-sm text-white/60">
                    <Loader2 size={14} className="animate-spin" /> Loading groups…
                  </p>
                ) : groups.length === 0 ? (
                  <p className="text-sm text-white/60">No groups yet. Connect the channel first.</p>
                ) : (
                  <div className="grid gap-2">
                    {groups.map((group) => (
                      <button
                        key={group.id}
                        type="button"
                        onClick={() =>
                          setDraft({
                            ...draft,
                            groupId: group.id,
                            groupName: group.name,
                            name: group.name,
                          })
                        }
                        className={`rounded-2xl border px-4 py-3 text-left ${
                          draft.groupId === group.id
                            ? 'border-[#ffc93c] bg-[#ffc93c]/10'
                            : 'border-white/10 bg-white/5 hover:border-white/30'
                        }`}
                      >
                        <p className="text-sm font-bold">{group.name}</p>
                        <p className="text-[11px] text-white/50">
                          {group.memberCount} members {group.isAdmin ? '· admin' : ''}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
                {draft.groupName ? (
                  <p className="mt-4 text-xs text-white/55">
                    “{draft.groupName}” selected. Click Next to set targeting.
                  </p>
                ) : null}
              </StepShell>
            ) : null}

            {draft.step === 'targeting' ? (
              <StepShell
                icon={<Waypoints size={18} />}
                title="Inherit project targeting?"
                copy="We prefill ICP from the workspace docs. Pick an option, then Next."
              >
                <div className="grid gap-3 md:grid-cols-2">
                  <ChannelPick
                    active={draft.inheritProjectTargeting}
                    title="Use project defaults"
                    hint="AI-filled ICP from Docs"
                    onClick={() => setDraft({ ...draft, inheritProjectTargeting: true })}
                  />
                  <ChannelPick
                    active={!draft.inheritProjectTargeting}
                    title="Customize later"
                    hint="Listener-specific ICP"
                    onClick={() => setDraft({ ...draft, inheritProjectTargeting: false })}
                  />
                </div>
              </StepShell>
            ) : null}

            {draft.step === 'first-message' ? (
              <StepShell
                icon={<MessageSquare size={18} />}
                title="First message in the group"
                copy="This is what we send when the listener goes live. Keep it useful. A pitch can get you kicked."
              >
                <textarea
                  value={draft.firstMessage}
                  onChange={(event) => setDraft({ ...draft, firstMessage: event.target.value })}
                  rows={6}
                  placeholder="Hey folks — listening in. If dispatch chaos comes up, happy to share what’s worked. No pitch."
                  className="w-full resize-none rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm outline-none"
                />
                {!lint.ok ? (
                  <p className="mt-2 text-xs text-amber-300">
                    Safety: {lint.flags.map((flag) => flag.reason).join(' · ')}
                  </p>
                ) : (
                  <p className="mt-2 text-xs text-emerald-300">Looks like a guest, not a salesperson.</p>
                )}
              </StepShell>
            ) : null}

            {draft.step === 'review' ? (
              <StepShell
                icon={<Check size={18} />}
                title="Launch this listener"
                copy="Refresh-safe: the draft already lives on the server."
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
                </dl>
                <input
                  value={draft.name}
                  onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                  className="mt-4 w-full rounded-2xl border border-white/10 bg-white/5 px-4 py-3 text-sm outline-none"
                  placeholder="Listener name"
                />
                <ActionButton
                  busy={busy}
                  disabled={!lint.ok}
                  onClick={() => void launch()}
                  className="mt-4 rounded-full bg-[#ffc93c] px-5 py-2.5 text-sm font-bold text-[#111114]"
                >
                  {busy ? 'Launching…' : 'Launch listener'}
                </ActionButton>
              </StepShell>
            ) : null}
          </section>
        </div>

        {error ? <p className="mt-6 text-sm text-red-300">{error}</p> : null}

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
      className={`rounded-3xl border p-5 text-left transition ${
        active ? 'border-[#ffc93c] bg-[#ffc93c]/10 shadow-[0_20px_60px_rgba(255,201,60,0.12)]' : 'border-white/10 bg-white/5 hover:border-white/25'
      }`}
    >
      <p className="text-base font-bold">{title}</p>
      <p className="mt-1 text-xs text-white/50">{hint}</p>
    </button>
  )
}
