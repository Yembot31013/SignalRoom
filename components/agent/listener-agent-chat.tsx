'use client'

import { useChat } from '@ai-sdk/react'
import { DefaultChatTransport, type UIMessage } from 'ai'
import { Loader2, Paperclip, SendHorizontal, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ChatMarkdown } from '@/components/agent/chat-markdown'
import { ToolDeed } from '@/components/agent/tool-deed'
import { classNames } from '@/components/signalroom/ui'
import {
  enqueueInterrupt,
  formatQueuedUserText,
  takeNextInterrupt,
  type QueuedUserTurn,
} from '@/lib/agent/interrupt-queue'
import { isKickoffUserMessage } from '@/lib/agent/kickoff'
import { readApiEnvelope } from '@/lib/http/envelope'

type PendingFile = { id: string; name: string; file: File }

export function ListenerAgentChat({ listenerId }: { listenerId: string }) {
  const transport = useMemo(
    () => new DefaultChatTransport({ api: `/api/listeners/${listenerId}/agent` }),
    [listenerId],
  )
  const [seed, setSeed] = useState<UIMessage[] | null>(null)
  const [hydrateError, setHydrateError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const response = await fetch(`/api/listeners/${listenerId}/agent`, { cache: 'no-store' })
        const envelope = readApiEnvelope(await response.json())
        if (!envelope?.success || !envelope.data || typeof envelope.data !== 'object') {
          if (!cancelled) setSeed([])
          return
        }
        const data = envelope.data as { messages?: UIMessage[] }
        if (!cancelled) setSeed(Array.isArray(data.messages) ? data.messages : [])
      } catch {
        if (!cancelled) {
          setHydrateError('Could not load prior chat — starting fresh is fine.')
          setSeed([])
        }
      }
    })()
    return () => {
      cancelled = true
    }
  }, [listenerId])

  if (seed === null) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center text-xs text-[var(--muted)]">
        <Loader2 className="mr-2 size-3.5 animate-spin" /> Loading agent…
      </div>
    )
  }

  return (
    <ListenerAgentChatSession
      key={listenerId}
      listenerId={listenerId}
      transport={transport}
      initialMessages={seed}
      hydrateError={hydrateError}
    />
  )
}

function ListenerAgentChatSession({
  listenerId,
  transport,
  initialMessages,
  hydrateError,
}: {
  listenerId: string
  transport: DefaultChatTransport<UIMessage>
  initialMessages: UIMessage[]
  hydrateError: string | null
}) {
  const { messages, sendMessage, status, stop, error } = useChat({
    transport,
    messages: initialMessages,
  })
  const [input, setInput] = useState('')
  const [files, setFiles] = useState<PendingFile[]>([])
  const [queueLen, setQueueLen] = useState(0)
  const [uploading, setUploading] = useState(false)
  const queueRef = useRef<QueuedUserTurn[]>([])
  const flushingRef = useRef(false)
  const bootstrappedRef = useRef(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const busy = status === 'submitted' || status === 'streaming'

  useEffect(() => {
    scrollerRef.current?.scrollTo({ top: scrollerRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, status, queueLen])

  // Kickoff is a user brief — trigger the agent once so it checks pulse/tools without a second bubble.
  useEffect(() => {
    if (bootstrappedRef.current || busy || status !== 'ready') return
    if (messages.length !== 1) return
    const first = messages[0]
    if (!first || !isKickoffUserMessage(first)) return
    const text = first.parts
      .filter((part): part is { type: 'text'; text: string } => part.type === 'text')
      .map((part) => part.text)
      .join('\n')
      .trim()
    if (!text) return
    bootstrappedRef.current = true
    void sendMessage({ text, messageId: first.id })
  }, [busy, messages, sendMessage, status])

  useEffect(() => {
    if (busy || flushingRef.current) return
    const { next, rest } = takeNextInterrupt(queueRef.current)
    if (!next) return
    queueRef.current = rest
    setQueueLen(rest.length)
    flushingRef.current = true
    void sendMessage({ text: formatQueuedUserText(next) }).finally(() => {
      flushingRef.current = false
    })
  }, [busy, sendMessage, status])

  async function uploadPendingFiles(): Promise<string[]> {
    if (files.length === 0) return []
    setUploading(true)
    const ids: string[] = []
    try {
      for (const pending of files) {
        const body = new FormData()
        body.set('file', pending.file)
        const response = await fetch(`/api/listeners/${listenerId}/artifacts`, {
          method: 'POST',
          body,
        })
        const envelope = readApiEnvelope(await response.json())
        if (!envelope?.success || !envelope.data || typeof envelope.data !== 'object') {
          throw new Error(envelope?.error ?? 'Upload failed')
        }
        const data = envelope.data as { artifact?: { id?: string } }
        if (data.artifact?.id) ids.push(data.artifact.id)
      }
      setFiles([])
      return ids
    } finally {
      setUploading(false)
    }
  }

  async function submit() {
    const text = input.trim()
    if ((!text && files.length === 0) || uploading) return

    const artifactIds = await uploadPendingFiles()
    const turn: QueuedUserTurn = { text, artifactIds }
    setInput('')

    if (busy) {
      // Stop further model steps after the in-flight tool settles — save tokens.
      void stop?.()
      queueRef.current = enqueueInterrupt(queueRef.current, turn)
      setQueueLen(queueRef.current.length)
      return
    }

    await sendMessage({ text: formatQueuedUserText(turn) })
  }

  return (
    <section className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <header className="shrink-0 border-b border-[var(--border)] px-4 py-3 dark:border-[#222226]">
        <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--muted)]">Listener agent</p>
        <p className="mt-0.5 text-xs text-[var(--muted)]">
          Approves lead fit + outreach direction. First DM sends after lead approval — no per-message gate.
        </p>
      </header>

      <div
        ref={scrollerRef}
        className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain px-4 py-4 custom-scrollbar"
      >
        {hydrateError ? <p className="text-[11px] text-amber-600">{hydrateError}</p> : null}
        {messages.length === 0 ? (
          <p className="text-xs text-[var(--muted)]">Kickoff will appear after launch.</p>
        ) : null}
        {messages.map((message) => (
          <div
            key={message.id}
            className={classNames(
              'max-w-[95%] space-y-1.5',
              message.role === 'user' ? 'ml-auto' : 'mr-auto',
            )}
          >
            <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--muted)]">
              {message.role === 'user' ? 'You' : 'Agent'}
            </p>
            {message.parts.map((part, index) => {
              if (part.type === 'text') {
                return (
                  <div
                    key={`${message.id}-t-${index}`}
                    className={classNames(
                      'rounded-2xl px-3 py-2',
                      message.role === 'user'
                        ? 'bg-[#111114] text-[#f5f5f5] dark:bg-[#f4f4f5] dark:text-[#111114]'
                        : 'border border-[var(--border)] bg-white dark:border-[#222226] dark:bg-[#1c1c20]',
                    )}
                  >
                    <ChatMarkdown text={part.text} />
                  </div>
                )
              }
              if (part.type.startsWith('tool-')) {
                const toolName = part.type.replace(/^tool-/, '')
                const state = 'state' in part ? String(part.state) : 'running'
                const inputPart = 'input' in part ? part.input : undefined
                const outputPart = 'output' in part ? part.output : undefined
                return (
                  <ToolDeed
                    key={`${message.id}-tool-${index}`}
                    toolName={toolName}
                    state={state}
                    input={inputPart}
                    output={outputPart}
                  />
                )
              }
              return null
            })}
          </div>
        ))}
        {status === 'submitted' ? (
          <p className="inline-flex items-center gap-2 text-[11px] text-[var(--muted)]">
            <Loader2 className="size-3 animate-spin" /> Thinking…
          </p>
        ) : null}
        {error ? (
          <p className="rounded-xl bg-red-50 px-3 py-2 text-[11px] text-red-700 dark:bg-red-950/40 dark:text-red-200">
            {error.message}
          </p>
        ) : null}
      </div>

      {queueLen > 0 ? (
        <p className="shrink-0 border-t border-[var(--border)] px-4 py-2 text-[11px] text-[var(--muted)] dark:border-[#222226]">
          {queueLen} message{queueLen === 1 ? '' : 's'} queued — will send right after the current tool/turn.
        </p>
      ) : null}

      {files.length > 0 ? (
        <ul className="flex shrink-0 flex-wrap gap-2 border-t border-[var(--border)] px-4 py-2 dark:border-[#222226]">
          {files.map((file) => (
            <li
              key={file.id}
              className="inline-flex items-center gap-1 rounded-full bg-[#fff3d6] px-2 py-1 text-[10px] font-bold dark:bg-[#242428]"
            >
              {file.name}
              <button
                type="button"
                aria-label={`Remove ${file.name}`}
                onClick={() => setFiles((current) => current.filter((row) => row.id !== file.id))}
                className="opacity-70 hover:opacity-100"
              >
                <X size={10} />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <form
        className="shrink-0 border-t border-[var(--border)] p-3 dark:border-[#222226]"
        onSubmit={(event) => {
          event.preventDefault()
          void submit()
        }}
      >
        <div className="flex items-end gap-2 rounded-2xl border border-[var(--border)] bg-white px-2 py-2 dark:border-[#222226] dark:bg-[#161619]">
          <input
            ref={fileRef}
            type="file"
            accept=".txt,.json,.md,text/plain,application/json"
            className="hidden"
            onChange={(event) => {
              const list = event.target.files
              if (!list) return
              const next = Array.from(list).map((file) => ({
                id: `${file.name}-${file.size}-${file.lastModified}`,
                name: file.name,
                file,
              }))
              setFiles((current) => [...current, ...next].slice(0, 4))
              event.target.value = ''
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex size-9 shrink-0 items-center justify-center rounded-xl text-[var(--muted)] hover:bg-black/5 dark:hover:bg-white/5"
            title="Attach WhatsApp export or file"
            aria-label="Attach file"
          >
            <Paperclip size={16} />
          </button>
          <textarea
            value={input}
            onChange={(event) => setInput(event.target.value)}
            rows={2}
            placeholder={
              busy
                ? 'Type to queue — sends after the current tool…'
                : 'Message the agent · attach chat export with 📎'
            }
            className="min-h-[44px] flex-1 resize-none bg-transparent py-2 text-sm outline-none"
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                event.preventDefault()
                void submit()
              }
            }}
          />
          <button
            type="submit"
            disabled={uploading || (!input.trim() && files.length === 0)}
            className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[var(--yellow)] text-[var(--ink)] disabled:opacity-40"
            aria-label="Send"
          >
            {uploading ? <Loader2 className="size-4 animate-spin" /> : <SendHorizontal size={16} />}
          </button>
        </div>
        <p className="mt-1.5 px-1 text-[10px] text-[var(--muted)]">
          {busy
            ? 'Interrupt queued — current tool finishes, then your note lands (saves tokens).'
            : 'Ctrl/⌘+Enter to send · attachments stored in blob for reuse.'}
        </p>
      </form>
    </section>
  )
}
