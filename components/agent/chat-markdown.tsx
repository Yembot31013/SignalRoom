'use client'

import { Fragment, type ReactNode } from 'react'
import { ChatArtifactChip } from '@/components/agent/chat-artifact-chip'
import { splitUserMessageContent } from '@/lib/agent/interrupt-queue'

/** Lightweight markdown for chat bubbles — bold, lists, headings. No extra deps. */
export function ChatMarkdown({
  text,
  tone = 'assistant',
}: {
  text: string
  tone?: 'user' | 'assistant'
}) {
  const { body, artifacts } = splitUserMessageContent(text)
  const blocks = body.replace(/\r\n/g, '\n').split(/\n{2,}/).filter((block) => block.trim())

  return (
    <div className="space-y-2 text-[12px] leading-5">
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
        const listLines = lines.filter((line) => /^[-*]\s+/.test(line) || /^\d+\.\s+/.test(line))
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
