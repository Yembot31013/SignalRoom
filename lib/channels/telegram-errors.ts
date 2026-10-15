/**
 * True Telegram flood / auth failures — not Vercel Blob typos that contain "want"/"wait".
 * The old /WAIT/i regex matched "if you want to overwrite" and paused sync falsely.
 */
export function isTelegramThrottleError(message: string): boolean {
  const text = message.trim()
  if (!text) return false
  if (/\bFLOOD(_WAIT)?(_\d+)?\b/i.test(text)) return true
  if (/\bRATE[_\s-]?LIMIT/i.test(text)) return true
  if (/\bSLOWMODE\b/i.test(text)) return true
  if (/\bAUTH_KEY(?:_[A-Z0-9]+)?\b/i.test(text)) return true
  // Teleproto often embeds wait seconds: "A wait of 32 seconds is required"
  if (/\bwait of \d+\s*seconds?\b/i.test(text)) return true
  if (/\bFLOOD_WAIT_(\d+)\b/i.test(text)) return true
  return false
}
