'use client'

import { Fragment, type ReactNode } from 'react'
import { ChatArtifactChip } from '@/components/agent/chat-artifact-chip'
import { CopyButton } from '@/components/agent/copy-button'
import { splitChatSegments } from '@/lib/agent/chat-segments'
import { splitUserMessageContent } from '@/lib/agent/interrupt-queue'
import { classNames } from '@/components/signalroom/ui'

/** Lightweight markdown for chat bubbles — bold, lists, headings, draft cards. */
export function ChatMarkdown({
  text,
  tone = 'assistant',
}: {
  text: string
  tone?: 'user' | 'assistant'
}) {
  const { body, artifacts } = splitUserMessageContent(text)
  const segments = splitChatSegments(body)

  return (
    <div className="space-y-2.5 text-[12px] leading-5">
      {artifacts.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {artifacts.map((artifact) => (
            <ChatArtifactChip
              key={artifact.id}
              id={artifact.id}
              name={artifact.name}
              tone={tone}
            />
          ))}
        </div>
      ) : null}

      {segments.map((segment, index) => {
        if (segment.type === 'draft') {
          return (
            <DraftCard
              key={`draft-${index}`}
              label={segment.label}
              text={segment.text}
              tone={tone}
            />
          )
        }
        if (segment.type === 'code') {
          return (
            <CodeCard
              key={`code-${index}`}
              lang={segment.lang}
              text={segment.text}
              tone={tone}
            />
          )
        }
        return <ProseBlocks key={`prose-${index}`} text={segment.text} />
      })}
    </div>
  )
}

function DraftCard({
  label,
  text,
  tone,
}: {
  label: string
  text: string
  tone: 'user' | 'assistant'
}) {
  return (
    <div
      className={classNames(
        'overflow-hidden rounded-xl border',
        tone === 'user'
          ? 'border-white/15 bg-white/10'
          : 'border-[#e8dfd0] bg-[#fffaf2] dark:border-[#3a3228] dark:bg-[#18140f]',
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-inherit px-2.5 py-1.5">
        <span
          className={classNames(
            'text-[10px] font-black uppercase tracking-wide',
            tone === 'user' ? 'text-white/70' : 'text-[#9a3412] dark:text-[#fdba74]',
          )}
        >
          {label}
        </span>
        <CopyButton value={text} label="Copy" />
      </div>
      <p
        className={classNames(
          'whitespace-pre-wrap px-3 py-2.5 text-[12px] leading-relaxed',
          tone === 'user' ? 'text-white' : 'text-[var(--ink)] dark:text-zinc-100',
        )}
      >
        {text}
      </p>
    </div>
  )
}

function CodeCard({
  lang,
  text,
  tone,
}: {
  lang?: string
  text: string
  tone: 'user' | 'assistant'
}) {
  return (
    <div
      className={classNames(
        'overflow-hidden rounded-xl border',
        tone === 'user'
          ? 'border-white/15 bg-black/20'
          : 'border-[var(--border)] bg-[#f6f4ef] dark:border-[#2a2a32] dark:bg-[#121215]',
      )}
    >
      <div className="flex items-center justify-between gap-2 border-b border-inherit px-2.5 py-1.5">
        <span className="font-mono text-[10px] font-bold text-[var(--muted)]">
          {lang || 'code'}
        </span>
        <CopyButton value={text} label="Copy" />
      </div>
      <pre className="overflow-x-auto px-3 py-2.5 font-mono text-[11px] leading-relaxed whitespace-pre-wrap">
        {text}
      </pre>
    </div>
  )
}

function ProseBlocks({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/).filter((block) => block.trim())
  return (
    <div className="space-y-2">
      {blocks.map((block, index) => {
        const trimmed = block.trim()
        if (/^###\s+/.test(trimmed)) {
          return (
            <h4 key={index} className="text-[12px] font-black tracking-tight">
              {renderInline(trimmed.replace(/^###\s+/, ''))}
            </h4>
          )
        }
        if (/^##\s+/.test(trimmed)) {
          return (
            <h3 key={index} className="text-[13px] font-black tracking-tight">
              {renderInline(trimmed.replace(/^##\s+/, ''))}
            </h3>
          )
        }
        if (/^#\s+/.test(trimmed)) {
          return (
            <h2 key={index} className="text-[13px] font-black tracking-tight">
              {renderInline(trimmed.replace(/^#\s+/, ''))}
            </h2>
          )
        }
        const lines = block.split('\n')
        const listLines = lines.filter(
          (line) => /^[-*]\s+/.test(line) || /^\d+\.\s+/.test(line),
        )
        if (listLines.length === lines.length && lines.length > 0) {
          const ordered = /^\d+\.\s+/.test(lines[0] ?? '')
          const ListTag = ordered ? 'ol' : 'ul'
          return (
            <ListTag
              key={index}
              className={
                ordered
                  ? 'list-decimal space-y-1 pl-4'
                  : 'list-disc space-y-1 pl-4 marker:text-current/70'
              }
            >
              {lines.map((line, lineIndex) => (
                <li key={lineIndex}>{renderInline(line.replace(/^([-*]|\d+\.)\s+/, ''))}</li>
              ))}
            </ListTag>
          )
        }
        return (
          <p key={index} className="whitespace-pre-wrap">
            {lines.map((line, lineIndex) => (
              <Fragment key={lineIndex}>
                {lineIndex > 0 ? <br /> : null}
                {renderInline(line)}
              </Fragment>
            ))}
          </p>
        )
      })}
    </div>
  )
}

function renderInline(text: string): ReactNode[] {
  const nodes: ReactNode[] = []
  const pattern = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g
  let last = 0
  let match: RegExpExecArray | null
  let key = 0
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > last) {
      nodes.push(text.slice(last, match.index))
    }
    const token = match[0]
    if (token.startsWith('**')) {
      nodes.push(
        <strong key={key++} className="font-extrabold">
          {token.slice(2, -2)}
        </strong>,
      )
    } else if (token.startsWith('*')) {
      nodes.push(
        <em key={key++} className="italic opacity-95">
          {token.slice(1, -1)}
        </em>,
      )
    } else {
      nodes.push(
        <code
          key={key++}
          className="rounded bg-black/10 px-1 py-0.5 font-mono text-[11px] dark:bg-white/10"
        >
          {token.slice(1, -1)}
        </code>,
      )
    }
    last = match.index + token.length
  }
  if (last < text.length) nodes.push(text.slice(last))
  return nodes
}
