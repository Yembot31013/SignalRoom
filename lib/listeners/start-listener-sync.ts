/** UI copy for the listener Sync button. */
export function describeSyncButtonLabel(options: {
  syncState: string | null | undefined
  activelyRunning?: boolean
  backfillDone?: boolean | null
  localBusy: boolean
}): string {
  if (options.localBusy || options.activelyRunning || options.syncState === 'running') {
    return 'Syncing…'
  }
  if (options.syncState === 'throttled') return 'Retry sync'
  if (options.backfillDone === false) return 'Continue sync'
  return 'Sync archive'
}
