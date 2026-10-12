import type { SendWindow } from '@/lib/schemas/schedule'
import { resolveRecipientZone } from '@/lib/schedule/geography-windows'
import type { SendUrgency } from '@/lib/schedule/send-urgency'

/**
 * Next instant (UTC ISO) inside a send window for the recipient's local timezone.
 * Urgency biases placement inside the window (hot sooner, soft later).
 * Walks up to 14 days; falls back to +1h if timezone math fails.
 */
export function nextSendSlot(input: {
  windows: SendWindow[]
  handle?: string
  phone?: string
  from?: Date
  /** Extra offset for bulk stagger */
  staggerMs?: number
  /** Bias within the local window. Default high (soon). */
  urgency?: SendUrgency
}): string {
  const from = input.from ?? new Date()
  const base = new Date(from.getTime() + (input.staggerMs ?? 0))
  const urgency = input.urgency ?? 'high'
  const window = resolveRecipientZone({
    windows: input.windows,
    handle: input.handle,
    phone: input.phone,
  })

  try {
    for (let dayOffset = 0; dayOffset < 14; dayOffset++) {
      const day = addUtcDays(base, dayOffset)
      const parts = zonedParts(day, window.timeZone)
      if (!window.days.includes(parts.weekday)) continue

      const start = wallTimeToUtc({
        year: parts.year,
        month: parts.month,
        day: parts.day,
        hour: window.startHour,
        minute: 0,
        timeZone: window.timeZone,
      })
      const endHour = Math.min(window.endHour, 23)
      const end = wallTimeToUtc({
        year: parts.year,
        month: parts.month,
        day: parts.day,
        hour: endHour,
        minute: window.endHour >= 24 ? 59 : 0,
        timeZone: window.timeZone,
      })

      if (dayOffset === 0 && base.getTime() >= start.getTime() && base.getTime() < end.getTime()) {
        return placeInsideOpenWindow(base, end, urgency)
      }
      if (start.getTime() > base.getTime()) {
        return placeAtUpcomingWindow(start, end, urgency)
      }
    }
  } catch {
    // fall through
  }
  return new Date(base.getTime() + 60 * 60 * 1000).toISOString()
}

/** Already inside today's window — urgency controls how soon. */
function placeInsideOpenWindow(base: Date, end: Date, urgency: SendUrgency): string {
  const soon = base.getTime() + 45_000
  if (urgency === 'immediate' || urgency === 'high') {
    return new Date(Math.min(soon, end.getTime() - 30_000)).toISOString()
  }
  if (urgency === 'normal') {
    const target = base.getTime() + 12 * 60_000
    return new Date(Math.min(Math.max(soon, target), end.getTime() - 5 * 60_000)).toISOString()
  }
  // low — drift toward the end of the window
  const late = end.getTime() - 40 * 60_000
  return new Date(Math.min(Math.max(soon, late), end.getTime() - 5 * 60_000)).toISOString()
}

/** Next window has not opened yet — urgency biases into that window. */
function placeAtUpcomingWindow(start: Date, end: Date, urgency: SendUrgency): string {
  const duration = Math.max(0, end.getTime() - start.getTime())
  if (urgency === 'immediate' || urgency === 'high') {
    return start.toISOString()
  }
  if (urgency === 'normal') {
    return new Date(start.getTime() + duration * 0.3).toISOString()
  }
  const late = end.getTime() - 45 * 60_000
  return new Date(Math.max(start.getTime(), late)).toISOString()
}

function addUtcDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000)
}

type LocalParts = {
  year: number
  month: number
  day: number
  weekday: number
  hour: number
  minute: number
}

function zonedParts(date: Date, timeZone: string): LocalParts {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    weekday: 'short',
  })
  const map = Object.fromEntries(
    fmt
      .formatToParts(date)
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, part.value]),
  )
  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  }
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    weekday: weekdayMap[map.weekday ?? 'Mon'] ?? 1,
    hour: Number(map.hour),
    minute: Number(map.minute),
  }
}

/** Convert a wall-clock time in `timeZone` to a UTC Date via offset probing. */
function wallTimeToUtc(input: {
  year: number
  month: number
  day: number
  hour: number
  minute: number
  timeZone: string
}): Date {
  let utc = new Date(Date.UTC(input.year, input.month - 1, input.day, input.hour, input.minute, 0))
  for (let i = 0; i < 3; i++) {
    const local = zonedParts(utc, input.timeZone)
    const desired = Date.UTC(input.year, input.month - 1, input.day, input.hour, input.minute, 0)
    const asLocal = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute, 0)
    const delta = desired - asLocal
    if (delta === 0) break
    utc = new Date(utc.getTime() + delta)
  }
  return utc
}
