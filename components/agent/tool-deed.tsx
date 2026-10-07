'use client'

import { useMemo, useState } from 'react'
import { Tip } from '@/components/ui/tip'
import { ToolDeedModal } from '@/components/agent/tool-deed-modal'
import { buildDeedDetailView } from '@/lib/agent/deed-detail'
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
  const [open, setOpen] = useState(false)
  const hasDetails = input !== undefined || output !== undefined
  const detail = useMemo(
    () => buildDeedDetailView({ toolName, state, input, output }),
    [toolName, state, input, output],
  )

  return (
    <div className="agent-deed-wrap">
      <Tip label={deed.hint} as="div" className="w-full max-w-full" side="top">
        <button
          type="button"
          className={classNames(
            'agent-deed',
            deed.phase === 'running' && 'agent-deed-running',
            deed.phase === 'done' && 'agent-deed-done',
            deed.phase === 'error' && 'agent-deed-error',
            hasDetails && 'agent-deed-interactive',
          )}
          aria-label={hasDetails ? `${deed.label}. Open details` : deed.hint}
          aria-haspopup={hasDetails ? 'dialog' : undefined}
          disabled={!hasDetails}
          onClick={() => {
            if (!hasDetails) return
            setOpen(true)
          }}
        >
          <span className="agent-deed-mark" aria-hidden="true">
            {deed.phase === 'running' ? (
              <span className="agent-deed-pulse" />
            ) : deed.phase === 'done' ? (
              '✓'
            ) : (
              '!'
            )}
          </span>
          <span className="agent-deed-label">{deed.label}</span>
        </button>
      </Tip>
      {hasDetails ? (
        <ToolDeedModal open={open} detail={detail} onClose={() => setOpen(false)} />
      ) : null}
    </div>
  )
}
