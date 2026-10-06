export type InboxFilterTab = 'needs-reply' | 'got-reply' | 'sent'

export const classNames = (...values: Array<string | false | null | undefined>) =>
  values.filter(Boolean).join(' ')

export const INBOX_TAB_EVENT = 'signalroom:inbox-tab'

export function emitInboxTab(tab: InboxFilterTab) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(INBOX_TAB_EVENT, { detail: tab }))
}

export function hostnameLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}
