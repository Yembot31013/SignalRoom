'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowRight,
  Check,
  CheckCircle2,
  FileSearch,
  Globe,
  Loader2,
  Search,
  SkipForward,
  Sparkles,
  TriangleAlert,
} from 'lucide-react'
import { FieldCanvas } from '@/components/onboarding/field-canvas'
import { onboardingEventSchema, type OnboardingEvent } from '@/lib/onboarding/events'

type Activity = OnboardingEvent & { id: number }

const STEPS = [
  { id: 1, label: 'Start', hint: 'Public product homepage' },
  { id: 2, label: 'Hunt gaps', hint: 'Search → open one page → note → next gap' },
  { id: 3, label: 'Playbook', hint: 'ICP and first DM from verified facts only' },
  { id: 4, label: 'Review', hint: 'Edit anything the site never stated' },
] as const

export function GenerateWorkspaceForm() {
  const router = useRouter()
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [focused, setFocused] = useState(false)
  const [energy, setEnergy] = useState(0)
  const [tilt, setTilt] = useState({ x: 0, y: 0 })
  const [error, setError] = useState<string | null>(null)
  const [activity, setActivity] = useState<Activity[]>([])
  const [insights, setInsights] = useState<Array<{ label: string; value: string }>>([])
  const [pagesRead, setPagesRead] = useState(0)
  const [skipped, setSkipped] = useState(0)
  const logRef = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const nextId = useRef(0)
  const energyTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const insightMap = useMemo(() => {
    const map = new Map<string, string>()
    for (const insight of insights) map.set(insight.label, insight.value)
    return map
  }, [insights])

  const current = activity.findLast((item) => item.kind !== 'insight')
  const inFlow = busy || done || activity.length > 0
  const step = resolveStep({ busy, done, error, activity })
  const recent = activity.filter((item) => item.kind !== 'insight').slice(-10)
  const latestThinking = activity.findLast((item) => item.kind === 'thinking')
  const chasingGaps =
    latestThinking && latestThinking.kind === 'thinking' ? latestThinking.gaps : []
  const lookingFor =
    latestThinking && latestThinking.kind === 'thinking' ? latestThinking.lookingFor : undefined

  useEffect(() => {
    return () => {
      if (energyTimer.current) clearTimeout(energyTimer.current)
    }
  }, [])

  function pulseEnergy(amount = 0.55) {
    setEnergy((prev) => Math.min(1, Math.max(prev, amount)))
    if (energyTimer.current) clearTimeout(energyTimer.current)
    energyTimer.current = setTimeout(() => setEnergy(0), 700)
  }

  function onCardPointer(event: React.PointerEvent<HTMLDivElement>) {
    if (inFlow) return
    const node = cardRef.current
    if (!node) return
    const rect = node.getBoundingClientRect()
    const px = (event.clientX - rect.left) / rect.width
    const py = (event.clientY - rect.top) / rect.height
    setTilt({
      x: (py - 0.5) * -8,
      y: (px - 0.5) * 10,
    })
  }

  function resetFlow() {
    setBusy(false)
    setDone(false)
    setError(null)
    setActivity([])
    setInsights([])
    setPagesRead(0)
    setSkipped(0)
    setTilt({ x: 0, y: 0 })
  }

  function pushEvent(event: OnboardingEvent) {
    // Capture id synchronously — reading nextId inside setState can collide when
    // many SSE events land in the same tick (updater runs after later increments).
    nextId.current += 1
    const id = nextId.current
    setActivity((prev) => [...prev, { ...event, id }])
    if (event.kind === 'page') setPagesRead((count) => count + 1)
    if (event.kind === 'skipped') setSkipped((count) => count + 1)
    if (event.kind === 'insight') {
      setInsights((prev) => {
        const without = prev.filter((item) => item.label !== event.label)
        return [...without, { label: event.label, value: event.value }]
      })
      pulseEnergy(0.7)
    }
    if (event.kind === 'page' || event.kind === 'search') pulseEnergy(0.45)
    requestAnimationFrame(() => {
      logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: 'smooth' })
    })
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setDone(false)
    setError(null)
    setActivity([])
    setInsights([])
    setPagesRead(0)
    setSkipped(0)
    nextId.current = 0
    pulseEnergy(0.85)
    try {
      const response = await fetch('/api/onboarding', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ websiteUrl: url }),
      })
      if (!response.ok || !response.body) {
        const payload: unknown = await response.json().catch(() => null)
        const message =
          payload && typeof payload === 'object' && 'error' in payload && typeof payload.error === 'string'
            ? payload.error
            : 'Could not start onboarding.'
        throw new Error(message)
      }
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      while (true) {
        const { done: streamDone, value } = await reader.read()
        if (streamDone) break
        buffer += decoder.decode(value, { stream: true })
        const chunks = buffer.split('\n\n')
        buffer = chunks.pop() ?? ''
        for (const chunk of chunks) {
          const line = chunk.replace(/^data:\s*/, '').trim()
          if (!line) continue
          const parsed = onboardingEventSchema.safeParse(JSON.parse(line))
          if (!parsed.success) continue
          if (parsed.data.kind === 'error') {
            pushEvent(parsed.data)
            throw new Error(parsed.data.message)
          }
          pushEvent(parsed.data)
          if (parsed.data.kind === 'done') {
            setDone(true)
            setBusy(false)
          }
        }
      }
      setBusy(false)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Onboarding failed.')
      setBusy(false)
    }
  }

  return (
    <div className="onboard-scene relative min-h-svh w-full overflow-hidden">
      <FieldCanvas
        energy={busy ? Math.max(energy, 0.55) : energy}
        focused={focused || busy}
        busy={busy}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      <div aria-hidden className="onboard-orb onboard-orb-a" />
      <div aria-hidden className="onboard-orb onboard-orb-b" />
      <div aria-hidden className="onboard-orb onboard-orb-c" />
      <div aria-hidden className="onboard-grid" />
      <div aria-hidden className="onboard-noise" />

      <div
        className={`relative z-10 mx-auto flex w-full flex-col px-5 sm:px-8 lg:px-10 ${
          inFlow
            ? 'h-svh max-h-svh max-w-4xl justify-start overflow-hidden py-6 lg:py-8'
            : 'min-h-svh max-w-6xl justify-center py-10'
        }`}
      >
        <div
          ref={cardRef}
          onPointerMove={onCardPointer}
          onPointerLeave={() => setTilt({ x: 0, y: 0 })}
          className={`onboard-glass relative w-full origin-center transition-[max-width,transform] duration-500 ease-out will-change-transform ${
            inFlow
              ? 'mx-auto flex min-h-0 max-h-full max-w-4xl flex-1 flex-col overflow-hidden'
              : 'mx-auto max-w-xl'
          }`}
          style={
            inFlow
              ? undefined
              : { transform: `perspective(1200px) rotateX(${tilt.x}deg) rotateY(${tilt.y}deg)` }
          }
        >
          <div aria-hidden className="onboard-glass-shine" />

          {inFlow ? (
            <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden p-5 sm:p-7">
              <div className="onboard-card-brand flex shrink-0 items-center gap-3 pb-5">
                <span className="onboard-mark" aria-hidden>
                  S
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold tracking-[0.22em] uppercase">SignalRoom</p>
                  <p className="truncate text-[11px] text-[var(--muted)]">{hostLabel(url)}</p>
                </div>
                {error || done ? (
                  <button
                    type="button"
                    onClick={resetFlow}
                    className="text-[11px] font-semibold text-[var(--muted)] hover:text-[var(--ink)]"
                  >
                    New URL
                  </button>
                ) : null}
              </div>

              <ol className="onboard-stepper mb-6 shrink-0">
                {STEPS.map((item) => {
                  const state =
                    item.id < step ? 'done' : item.id === step ? (error && item.id !== 4 ? 'error' : 'active') : 'idle'
                  return (
                    <li key={`step-${item.id}`} className={`onboard-step is-${state}`}>
                      <span className="onboard-step-index">
                        {state === 'done' ? <Check size={11} strokeWidth={3} /> : item.id}
                      </span>
                      <span className="onboard-step-label">{item.label}</span>
                    </li>
                  )
                })}
              </ol>

              {error ? (
                <div
                  role="alert"
                  className="mb-5 flex shrink-0 gap-2.5 rounded-2xl border border-red-400/40 bg-red-500/10 px-3.5 py-3 text-xs leading-relaxed text-red-800 dark:text-red-100"
                >
                  <TriangleAlert size={15} className="mt-0.5 shrink-0 text-red-600 dark:text-red-300" />
                  <div>
                    <p className="font-semibold text-red-900 dark:text-red-50">Could not finish this step</p>
                    <p className="mt-1 opacity-90">{error}</p>
                  </div>
                </div>
              ) : null}

              {done ? (
                <div className="mb-5 flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--yellow)]/40 bg-[var(--yellow)]/10 px-4 py-3">
                  <p className="text-sm font-semibold">Brief is ready for review.</p>
                  <button
                    type="button"
                    onClick={() => {
                      router.push('/docs')
                      router.refresh()
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--ink)] px-4 py-2 text-xs font-bold text-[var(--cream)] dark:bg-white dark:text-[#111114]"
                  >
                    Open project docs
                    <ArrowRight size={12} />
                  </button>
                </div>
              ) : null}

              {step === 2 && (chasingGaps.length > 0 || lookingFor) ? (
                <div className="mb-5 shrink-0 rounded-2xl border border-white/10 bg-black/10 px-4 py-3 dark:bg-white/[0.03]">
                  <p className="status-label text-[9px] text-[var(--muted)]">Gap loop</p>
                  {lookingFor ? (
                    <p className="mt-2 text-xs font-semibold">Currently hunting: {lookingFor}</p>
                  ) : (
                    <p className="mt-2 text-xs font-semibold">Checking what’s still empty…</p>
                  )}
                  {chasingGaps.length > 0 ? (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {chasingGaps.map((gap, index) => (
                        <span key={`gap-${index}-${gap}`} className="onboard-chip text-[10px]">
                          {gap}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className="grid min-h-0 flex-1 gap-6 overflow-hidden lg:grid-cols-[0.95fr_1.05fr]">
                <section className="flex min-h-0 min-w-0 flex-col overflow-hidden">
                  <p className="status-label shrink-0 text-[9px] text-[var(--muted)]">Loop trail</p>
                  <p className="mt-2 shrink-0 text-sm font-semibold leading-relaxed">
                    {error
                      ? STEPS[step - 1]?.hint
                      : current?.message || STEPS[step - 1]?.hint}
                  </p>
                  <p className="mt-3 shrink-0 text-[11px] text-[var(--muted)]">
                    {pagesRead} pages · {skipped} skipped · {insightMap.size} facts noted
                  </p>
                  <div
                    ref={logRef}
                    className="custom-scrollbar mt-4 min-h-0 flex-1 space-y-1.5 overflow-y-auto overscroll-contain pr-1"
                  >
                    {recent.map((item) => (
                      <ActivityRow key={`trail-${item.id}`} event={item} compact />
                    ))}
                    {busy ? (
                      <p className="flex items-center gap-2 px-1 py-2 text-xs text-[var(--muted)]">
                        <Loader2 size={12} className="animate-spin" /> Thinking the next gap…
                      </p>
                    ) : null}
                  </div>
                </section>

                <section className="flex min-h-0 min-w-0 flex-col overflow-hidden">
                  <div className="flex shrink-0 items-baseline justify-between gap-2">
                    <p className="status-label text-[9px] text-[var(--muted)]">Evidence so far</p>
                    {insightMap.size > 0 ? (
                      <p className="text-[10px] text-[var(--muted)]">{insightMap.size} facts</p>
                    ) : null}
                  </div>
                  <dl className="custom-scrollbar mt-3 min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain pr-1">
                    {insightMap.size === 0 ? (
                      <p className="text-xs text-[var(--muted)]">
                        Facts land here only after a page is opened for a specific gap.
                      </p>
                    ) : (
                      [...insightMap.entries()].map(([label, value]) => (
                        <div key={`evidence-${label}`} className="onboard-insight">
                          <dt className="status-label text-[9px] text-[var(--muted)]">{label}</dt>
                          <dd className="mt-1 line-clamp-3 text-xs leading-relaxed">{value}</dd>
                        </div>
                      ))
                    )}
                  </dl>
                </section>
              </div>
            </div>
          ) : (
            <div className="relative space-y-6 p-6 sm:p-8">
              <div className="onboard-card-brand flex items-center gap-3 pb-5">
                <span className="onboard-mark" aria-hidden>
                  S
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-semibold tracking-[0.22em] uppercase">SignalRoom</p>
                  <p className="text-[11px] text-[var(--muted)]">New workspace</p>
                </div>
              </div>

              <div>
                <p className="status-label text-[10px] text-[var(--yellow)]">Step 01 of 04</p>
                <h1 className="onboard-title mt-3 text-[2rem] leading-[1.1] font-semibold tracking-tight sm:text-[2.45rem]">
                  Paste the product URL
                </h1>
                <p className="mt-3 max-w-md text-sm leading-relaxed text-[var(--muted)]">
                  An analyst hunts one missing fact at a time — search, open a page, note evidence,
                  then the next gap. It does not dump the whole site or invent answers.
                </p>
              </div>

              <form onSubmit={onSubmit} className="space-y-4">
                <label className="block">
                  <span className="mb-2 flex items-center justify-between text-xs font-semibold">
                    Website
                    <span className="font-mono text-[10px] tracking-[0.14em] text-[var(--muted)] uppercase">
                      https
                    </span>
                  </span>
                  <div className={`onboard-input-shell ${focused ? 'is-focused' : ''}`}>
                    <Globe size={15} className="shrink-0 text-[var(--muted)]" />
                    <input
                      value={url}
                      onChange={(event) => {
                        setUrl(event.target.value)
                        pulseEnergy(0.35 + Math.min(0.4, event.target.value.length * 0.01))
                      }}
                      onFocus={() => {
                        setFocused(true)
                        pulseEnergy(0.5)
                      }}
                      onBlur={() => setFocused(false)}
                      type="url"
                      required
                      placeholder="https://business.kiloapp.org"
                      className="w-full bg-transparent text-sm outline-none placeholder:text-[var(--muted)]/70"
                    />
                  </div>
                </label>

                <button type="submit" className="onboard-cta group">
                  <span className="relative z-10 flex items-center justify-center gap-2">
                    <Sparkles size={16} />
                    Generate workspace
                    <ArrowRight
                      size={15}
                      className="transition-transform duration-300 group-hover:translate-x-0.5"
                    />
                  </span>
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function resolveStep({
  done,
  activity,
}: {
  busy: boolean
  done: boolean
  error: string | null
  activity: Activity[]
}): number {
  if (done || activity.some((item) => item.kind === 'done' || item.kind === 'workspace')) return 4
  // Playbook only after the hunt stops (finishResearch → extracting) or synthesis starts.
  if (activity.some((item) => item.kind === 'extracting' || item.kind === 'enriching')) return 3
  if (activity.length > 0) return 2
  return 1
}

function hostLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url || 'Product site'
  }
}

function ActivityRow({ event, compact }: { event: OnboardingEvent; compact?: boolean }) {
  const icon =
    event.kind === 'page' ? (
      <Globe size={13} />
    ) : event.kind === 'search' ? (
      <Search size={13} />
    ) : event.kind === 'thinking' ? (
      <Sparkles size={13} />
    ) : event.kind === 'skipped' ? (
      <SkipForward size={13} />
    ) : event.kind === 'done' || event.kind === 'workspace' ? (
      <CheckCircle2 size={13} />
    ) : event.kind === 'error' ? (
      <TriangleAlert size={13} />
    ) : event.kind === 'insight' ? (
      <Check size={13} />
    ) : (
      <FileSearch size={13} />
    )

  return (
    <article className="flex gap-2.5 rounded-xl px-1 py-1.5">
      <span className="mt-0.5 text-[var(--muted)]">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium">{event.message}</p>
        {!compact && event.kind === 'page' ? (
          <p className="mt-1 text-[11px] leading-relaxed text-[var(--muted)]">{event.snippet}</p>
        ) : null}
        {event.kind === 'fetching' || event.kind === 'page' || event.kind === 'skipped' ? (
          <p className="mt-0.5 truncate font-mono text-[10px] text-[var(--muted)]">{event.url}</p>
        ) : null}
        {event.kind === 'search' ? (
          <p className="mt-0.5 font-mono text-[10px] text-[var(--muted)]">query · {event.query}</p>
        ) : null}
      </div>
    </article>
  )
}
