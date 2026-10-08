/** Map Telegram MTProto RPC codes to user-facing copy for the connect wizard. */

const FRIENDLY: Record<string, string> = {
  PASSWORD_HASH_INVALID:
    'That 2FA password was not accepted. Use your Telegram cloud password (Settings → Privacy and Security → Two-Step Verification), not the login code or phone lock.',
  PASSWORD_EMPTY: 'Enter your Telegram 2FA cloud password.',
  SRP_PASSWORD_CHANGED: 'Your 2FA password changed. Request a new login code and try again.',
  PHONE_CODE_INVALID: 'That login code is wrong or expired. Request a new code.',
  PHONE_CODE_EXPIRED: 'That login code expired. Request a new code.',
  PHONE_NUMBER_INVALID: 'Telegram rejected that phone number. Check the country code and try again.',
  PHONE_NUMBER_BANNED: 'This phone number is banned on Telegram.',
  SESSION_PASSWORD_NEEDED: 'This account has 2FA enabled. Enter your Telegram cloud password.',
  AUTH_KEY_UNREGISTERED:
    'The Telegram login session expired. Go back, send a new code, and try again.',
  SESSION_REVOKED:
    'This Telegram session was revoked. Go back, send a new code, and try again.',
  FLOOD_WAIT: 'Telegram is rate-limiting login. Wait a minute, then try again.',
}

export function telegramRpcCode(error: unknown): string {
  if (error && typeof error === 'object' && 'errorMessage' in error) {
    const raw = String((error as { errorMessage?: string }).errorMessage ?? '')
    const flood = raw.match(/^FLOOD_WAIT_(\d+)$/)
    if (flood) return 'FLOOD_WAIT'
    return raw
  }
  if (error instanceof Error) {
    const match = error.message.match(/\b([A-Z][A-Z0-9_]{3,})\b/)
    return match?.[1] ?? ''
  }
  return ''
}

export function friendlyTelegramLoginError(error: unknown, fallback: string): string {
  const code = telegramRpcCode(error)
  if (code && FRIENDLY[code]) return FRIENDLY[code]
  if (code) return `${fallback} (${code}).`
  if (error instanceof Error && error.message.trim()) return error.message
  return fallback
}

export function isTelegramPasswordInvalid(error: unknown): boolean {
  const code = telegramRpcCode(error)
  return code === 'PASSWORD_HASH_INVALID' || code === 'PASSWORD_EMPTY'
}

export function isTelegramSessionDead(error: unknown): boolean {
  const code = telegramRpcCode(error)
  return (
    code === 'AUTH_KEY_UNREGISTERED' ||
    code === 'SESSION_REVOKED' ||
    code === 'SESSION_EXPIRED' ||
    code === 'AUTH_KEY_INVALID'
  )
}
