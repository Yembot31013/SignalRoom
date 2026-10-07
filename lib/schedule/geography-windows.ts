import { createId } from '@/lib/ids'
import type { SendWindow } from '@/lib/schemas/schedule'

type GeoRule = {
  match: RegExp
  label: string
  timeZone: string
  startHour: number
  endHour: number
  days?: number[]
}

/** Best-effort map from ICP geography / market labels → local send windows. */
const GEO_RULES: GeoRule[] = [
  {
    match: /\b(nigeria|lagos|abuja|port\s*harcourt|phc|ibadan|kano|lekki|ikeja|enugu)\b/i,
    label: 'Nigeria',
    timeZone: 'Africa/Lagos',
    startHour: 9,
    endHour: 18,
  },
  {
    match: /\b(ghana|accra|kumasi)\b/i,
    label: 'Ghana',
    timeZone: 'Africa/Accra',
    startHour: 9,
    endHour: 18,
  },
  {
    match: /\b(kenya|nairobi|mombasa)\b/i,
    label: 'Kenya',
    timeZone: 'Africa/Nairobi',
    startHour: 9,
    endHour: 18,
  },
  {
    match: /\b(south\s*africa|johannesburg|cape\s*town|durban)\b/i,
    label: 'South Africa',
    timeZone: 'Africa/Johannesburg',
    startHour: 9,
    endHour: 17,
  },
  {
    match: /\b(uk|united\s*kingdom|london|england|manchester)\b/i,
    label: 'United Kingdom',
    timeZone: 'Europe/London',
    startHour: 9,
    endHour: 17,
  },
  {
    match: /\b(uae|dubai|abu\s*dhabi|united\s*arab)\b/i,
    label: 'UAE',
    timeZone: 'Asia/Dubai',
    startHour: 9,
    endHour: 18,
  },
  {
    match: /\b(india|mumbai|delhi|bangalore|bengaluru)\b/i,
    label: 'India',
    timeZone: 'Asia/Kolkata',
    startHour: 10,
    endHour: 19,
  },
  {
    match: /\b(usa|united\s*states|new\s*york|nyc|california|texas)\b/i,
    label: 'United States (Eastern)',
    timeZone: 'America/New_York',
    startHour: 9,
    endHour: 17,
  },
  {
    match: /\b(canada|toronto|vancouver)\b/i,
    label: 'Canada (Eastern)',
    timeZone: 'America/Toronto',
    startHour: 9,
    endHour: 17,
  },
]

const WEEKDAYS = [1, 2, 3, 4, 5]

/** Phone / WhatsApp country calling code → IANA zone (common fleet markets). */
const CALLING_CODE_ZONES: Array<{ prefix: string; timeZone: string; label: string }> = [
  { prefix: '234', timeZone: 'Africa/Lagos', label: 'Nigeria' },
  { prefix: '233', timeZone: 'Africa/Accra', label: 'Ghana' },
  { prefix: '254', timeZone: 'Africa/Nairobi', label: 'Kenya' },
  { prefix: '27', timeZone: 'Africa/Johannesburg', label: 'South Africa' },
  { prefix: '44', timeZone: 'Europe/London', label: 'United Kingdom' },
  { prefix: '971', timeZone: 'Asia/Dubai', label: 'UAE' },
  { prefix: '91', timeZone: 'Asia/Kolkata', label: 'India' },
  { prefix: '1', timeZone: 'America/New_York', label: 'US/Canada' },
]

export function buildWindowsFromGeographies(labels: string[]): SendWindow[] {
  const seen = new Set<string>()
  const windows: SendWindow[] = []
  for (const label of labels) {
    const rule = GEO_RULES.find((row) => row.match.test(label))
    if (!rule) continue
    if (seen.has(rule.timeZone)) continue
    seen.add(rule.timeZone)
    windows.push({
      id: createId('win'),
      label: rule.label,
      timeZone: rule.timeZone,
      days: rule.days ?? WEEKDAYS,
      startHour: rule.startHour,
      endHour: rule.endHour,
    })
  }
  if (windows.length === 0) {
    windows.push({
      id: createId('win'),
      label: 'Default (Lagos)',
      timeZone: 'Africa/Lagos',
      days: WEEKDAYS,
      startHour: 9,
      endHour: 18,
    })
  }
  return windows
}

export function resolveRecipientZone(input: {
  handle?: string
  phone?: string
  windows: SendWindow[]
}): SendWindow {
  const digits = `${input.phone ?? ''}${input.handle ?? ''}`.replace(/\D/g, '')
  for (const row of CALLING_CODE_ZONES) {
    if (digits.startsWith(row.prefix) || digits.startsWith(`0${row.prefix}`)) {
      const match = input.windows.find((window) => window.timeZone === row.timeZone)
      if (match) return match
      return {
        id: createId('win'),
        label: row.label,
        timeZone: row.timeZone,
        days: WEEKDAYS,
        startHour: 9,
        endHour: 18,
      }
    }
  }
  return input.windows[0]!
}
