export type SendEtaKind = 'future' | 'due' | 'invalid'

export type SendEta = {
  kind: SendEtaKind
  /** Chip / badge: "Sends in 2h", "Due now", "Due — retrying" */
  shortLabel: string
  /** Sentence: "Sends in about 2 hours (Tue, 9:00 AM)" */
  label: string
  /** Absolute local time for tooltips / secondary line */
  absolute: string
  /** Milliseconds until send; negative when overdue */
  msUntil: number
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

function formatAbsolute(at: Date): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(at)
}

function formatCompactAbsolute(at: Date): string {
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(at)
}

function unitLabel(value: number, unit: 'm' | 'h' | 'd'): string {
  if (unit === 'm') return value === 1 ? '1m' : `${value}m`
  if (unit === 'h') return value === 1 ? '1h' : `${value}h`
  return value === 1 ? '1d' : `${value}d`
}

function unitSentence(value: number, unit: 'minute' | 'hour' | 'day'): string {
  const plural = value === 1 ? unit : `${unit}s`
  return `${value} ${plural}`
}

/**
 * Calm relative ETA for queued outbound sends (not a ticking second clock).
 */
export function formatSendEta(iso: string, now: Date = new Date()): SendEta {
  const atMs = Date.parse(iso)
  if (Number.isNaN(atMs)) {
    return {
      kind: 'invalid',
      shortLabel: 'Scheduled',
      label: 'Scheduled',
      absolute: iso,
      msUntil: 0,
    }
  }

  const at = new Date(atMs)
  const absolute = formatAbsolute(at)
  const compact = formatCompactAbsolute(at)
  const msUntil = atMs - now.getTime()

  if (msUntil <= 0) {
    // Overdue by more than a few minutes → do not pretend it already went out.
    const overdueMs = -msUntil
    if (overdueMs > 5 * MINUTE) {
      return {
        kind: 'due',
        shortLabel: 'Due — retrying',
        label: `Due since ${absolute} — waiting for the send worker (not delivered yet)`,
        absolute,
        msUntil,
      }
    }
    return {
      kind: 'due',
      shortLabel: 'Due now',
      label: `Due now — window opened ${absolute} (not delivered until the send worker succeeds)`,
      absolute,
      msUntil,
    }
  }

  let shortRel: string
  let longRel: string
  if (msUntil < HOUR) {
    const minutes = Math.max(1, Math.round(msUntil / MINUTE))
    shortRel = unitLabel(minutes, 'm')
    longRel = unitSentence(minutes, 'minute')
  } else if (msUntil < DAY) {
    const hours = Math.max(1, Math.round(msUntil / HOUR))
    shortRel = unitLabel(hours, 'h')
    longRel = unitSentence(hours, 'hour')
  } else {
    const days = Math.max(1, Math.round(msUntil / DAY))
    shortRel = unitLabel(days, 'd')
    longRel = unitSentence(days, 'day')
  }

  return {
    kind: 'future',
    shortLabel: `Sends in ${shortRel}`,
    label: `Sends in about ${longRel} (${compact})`,
    absolute,
    msUntil,
  }
}
