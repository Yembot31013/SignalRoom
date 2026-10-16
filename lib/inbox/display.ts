/** Empty lead metadata shows as dashes until the listener fills them in. */
export function dash(value?: string | null): string {
  const trimmed = value?.trim()
  return trimmed ? trimmed : '---'
}

const TONES = [
  'bg-[#ffb6d9]',
  'bg-[#b7e58a]',
  'bg-[#9eddf0]',
  'bg-[#b9eee1]',
  'bg-[#c9b6ff]',
  'bg-[#d8c9ff]',
  'bg-[#ffc93c]',
  'bg-[#ffd39b]',
  'bg-[#ffc1a8]',
] as const

export function toneFromId(id: string): string {
  let hash = 0
  for (let i = 0; i < id.length; i += 1) hash = (hash * 31 + id.charCodeAt(i)) >>> 0
  return TONES[hash % TONES.length]!
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || '??'
}

export function timeAgo(iso?: string | null, now = new Date()): string {
  if (!iso) return '---'
  const then = Date.parse(iso)
  if (Number.isNaN(then)) return '---'
  const seconds = Math.max(0, Math.round((now.getTime() - then) / 1000))
  if (seconds < 45) return 'just now'
  if (seconds < 3600) return `${Math.max(1, Math.round(seconds / 60))}m ago`
  if (seconds < 86400) return `${Math.max(1, Math.round(seconds / 3600))}h ago`
  if (seconds < 86400 * 7) return `${Math.max(1, Math.round(seconds / 86400))}d ago`
  return new Date(then).toLocaleDateString([], { month: 'short', day: 'numeric' })
}

/** Mind hunt strip: active progress or last finished time (TG + WA). */
export function huntActivityLine(input: {
  status: string
  active: boolean
  evaluated: number
  addedToMind: number
  candidateCount: number
  updatedAt?: string | null
  now?: Date
}): { label: string; title: string } {
  const now = input.now ?? new Date()
  const when = input.updatedAt?.trim() || null
  const whenAgo = when ? timeAgo(when, now) : null
  const whenFull = when ? formatFullLocal(when) : null

  if (input.active) {
    const progress = `Hunting in the background — evaluated ${input.evaluated}/${input.candidateCount}, added ${input.addedToMind} to Mind`
    const label = whenAgo ? `${progress} · last activity ${whenAgo}` : progress
    return {
      label: `${label}.`,
      title: whenFull ? `Last hunt activity ${whenFull}` : 'Hunt running',
    }
  }

  const statusLabel =
    input.status === 'done'
      ? 'finished'
      : input.status === 'failed'
        ? 'failed'
        : input.status === 'cancelled'
          ? 'cancelled'
          : input.status
  const base = whenAgo
    ? `Last hunt ${whenAgo} (${statusLabel})`
    : `Last hunt ${statusLabel}`
  const stats = `evaluated ${input.evaluated}, added ${input.addedToMind} to Mind`
  return {
    label: `${base} · ${stats}.`,
    title: whenFull ? `Last hunt ${whenFull}` : `Hunt ${statusLabel}`,
  }
}

/** Quiet Mind-card line: "Added 2h ago · Updated just now" (never raw ISO). */
export function mindTimestampLine(input: {
  mindAddedAt?: string | null
  aiMindUpdatedAt?: string | null
  now?: Date
}): { label: string; title: string } | null {
  const now = input.now ?? new Date()
  const added = input.mindAddedAt?.trim() || null
  const updated = input.aiMindUpdatedAt?.trim() || null
  if (!added && !updated) return null

  const parts: string[] = []
  const titles: string[] = []
  if (added) {
    parts.push(`Added ${timeAgo(added, now)}`)
    titles.push(`Added ${formatFullLocal(added)}`)
  }
  if (updated && updated !== added) {
    parts.push(`Updated ${timeAgo(updated, now)}`)
    titles.push(`Updated ${formatFullLocal(updated)}`)
  } else if (updated && !added) {
    parts.push(`Updated ${timeAgo(updated, now)}`)
    titles.push(`Updated ${formatFullLocal(updated)}`)
  }
  if (parts.length === 0) return null
  return { label: parts.join(' · '), title: titles.join(' · ') }
}

function formatFullLocal(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function shortDate(iso?: string | null): string {
  if (!iso) return '---'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '---'
  return date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })
}

export function whyLeadFitsLine(input: {
  company?: string | null
  role?: string | null
  listenerName?: string | null
  outreachDirection?: string | null
}): string {
  const company = input.company?.trim()
  const role = input.role?.trim()
  const listener = input.listenerName?.trim()
  const direction = input.outreachDirection?.trim()
  if (direction) return direction
  if (company && role) return `${company} · ${role} matches this listener’s ICP.`
  if (company) return `${company} matches this listener’s targeting brief.`
  if (listener) return `Spotted in ${listener} — pending richer profile from the listener agent.`
  return 'Listener flagged this contact — profile details still filling in.'
}
