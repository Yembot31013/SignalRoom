'use client'

import { toolDeedFor } from '@/lib/agent/deeds'
import { classNames } from '@/components/signalroom/ui'

export function ToolDeed({
  toolName,
  state,
  input,
  output,
}: {
  toolName: string
  state: string
  input?: unknown
  output?: unknown
}) {
  const deed = toolDeedFor({ toolName, state, input, output })
  return (
    <div
      className={classNames(
        'agent-deed',
        deed.phase === 'running' && 'agent-deed-running',
        deed.phase === 'done' && 'agent-deed-done',
        deed.phase === 'error' && 'agent-deed-error',
      )}
      role="status"
      aria-label={deed.hint}
      title={deed.hint}
    >
      <span className="agent-deed-mark" aria-hidden="true">
        {deed.phase === 'running' ? <span className="agent-deed-pulse" /> : deed.phase === 'done' ? '✓' : '!'}
      </span>
      <span className="agent-deed-label">{deed.label}</span>
    </div>
  )
}
