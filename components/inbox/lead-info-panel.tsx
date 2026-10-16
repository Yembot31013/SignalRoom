'use client'

import { useState } from 'react'
import {
  Building2,
  Copy,
  Check,
  FileText,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react'
import { WhatsAppIcon } from '@/components/signalroom/channel-icons'
import { readApiEnvelope } from '@/lib/http/envelope'
import { dash, initials, shortDate, toneFromId, whyLeadFitsLine } from '@/lib/inbox/display'

export type LeadInfoData = {
  id: string
  name: string
  role?: string
  company?: string
  bio?: string
  phone?: string
  handle?: string
  channel?: string
  avatarUrl?: string
  profileAbout?: string
  listenerName?: string
  source?: string
  signalQuote?: string
  signalContext?: string
  reasons?: string[]
  outreachDirection?: string
  intentScore?: number
  dealEstimate?: string
  timestamp?: string
  notes?: Array<{ id: string; author: string; text: string; time: string }>
}

export function LeadInfoPanel({
  lead,
  onClose,
  onUpdated,
}: {
  lead: LeadInfoData
  onClose: () => void
  onUpdated?: () => void
}) {
  const [noteText, setNoteText] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const phone = dash(lead.phone || lead.handle)
  const role = dash(lead.role)
  const company = dash(lead.company)
  const bio = dash(lead.bio || lead.profileAbout)
  const deal = dash(lead.dealEstimate)
  const listener = dash(lead.listenerName || lead.source)
  const reasons = (lead.reasons ?? []).filter((row) => row.trim().length > 0)
  const tone = toneFromId(lead.id)

  async function copyPhone() {
    if (phone === '---') return
    try {
      await navigator.clipboard.writeText(phone)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      // ignore
    }
  }

  async function saveNote() {
    const text = noteText.trim()
    if (!text || busy) return
    setBusy(true)
    setError(null)
    try {
      const response = await fetch(`/api/leads/${lead.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: { text } }),
      })
      const envelope = readApiEnvelope(await response.json())
      if (!response.ok || !envelope?.success) {
        throw new Error(envelope?.error ?? 'Could not save note.')
      }
      setNoteText('')
      onUpdated?.()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save note.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <aside className="relative flex h-full min-h-0 w-[320px] shrink-0 flex-col border-l border-[var(--border)] bg-[#fffcf7] dark:border-[#222226] dark:bg-[#111114] 2xl:w-[340px]">
      <div className="flex shrink-0 items-center justify-between border-b border-[var(--border)] px-4 py-3.5 dark:border-[#222226]">
        <div className="flex items-center gap-2">
          <ShieldCheck size={15} className="text-[#3e8a1d] dark:text-[#4ade80]" />
          <h3 className="status-label text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">
            Lead Data
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close lead data"
          className="flex size-6 items-center justify-center rounded-full text-[var(--muted)] hover:bg-[#f2ece1] hover:text-[var(--ink)] dark:text-[#8c8c9a] dark:hover:bg-[#202026] dark:hover:text-white"
        >
          <X size={14} />
        </button>
      </div>

      <div className="custom-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden p-4">
        <div className="rounded-2xl border border-[var(--border)] bg-white p-4 shadow-2xs dark:border-[#26262b] dark:bg-[#161619]">
          <div className="flex items-start gap-3">
            {lead.avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={lead.avatarUrl}
                alt=""
                className="size-11 shrink-0 rounded-xl object-cover ring-2 ring-[#fff4df] dark:ring-[#26262b]"
              />
            ) : (
              <div
                className={`flex size-11 shrink-0 items-center justify-center rounded-xl text-xs font-black text-[var(--ink)] ring-2 ring-[#fff4df] dark:ring-[#26262b] ${tone}`}
              >
                {initials(lead.name)}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-black text-[var(--ink)] dark:text-white">
                {dash(lead.name)}
              </p>
              <p className="truncate text-xs text-[var(--muted)] dark:text-[#8c8c9a]">{role}</p>
              <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] font-bold text-[var(--ink)] dark:text-zinc-200">
                <Building2 size={12} className="shrink-0 text-[var(--muted)] dark:text-[#8c8c9a]" />
                {company}
              </p>
            </div>
          </div>

          <p className="mt-3 text-xs leading-relaxed text-[#524c43] dark:text-zinc-400">{bio}</p>

          <div className="mt-3.5 flex items-center justify-between rounded-xl bg-[#f8f4ec] p-2.5 text-xs dark:bg-[#1c1c22]">
            <div className="min-w-0">
              <span className="block text-[9px] font-bold uppercase tracking-wider text-[var(--muted)] dark:text-[#767682]">
                Direct contact
              </span>
              <span className="block truncate font-mono text-[11px] font-bold text-[var(--ink)] dark:text-white">
                {phone}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void copyPhone()}
              disabled={phone === '---'}
              className="flex size-7 items-center justify-center rounded-lg bg-white text-[var(--muted)] shadow-2xs hover:text-[var(--ink)] disabled:opacity-40 dark:bg-[#25252c] dark:text-[#8c8c9a] dark:hover:text-white"
              title="Copy"
            >
              {copied ? <Check size={12} className="text-[#356e18]" /> : <Copy size={12} />}
            </button>
          </div>

          {lead.channel === 'whatsapp' && phone !== '---' ? (
            <a
              href={`https://wa.me/${phone.replace(/\D/g, '')}`}
              target="_blank"
              rel="noreferrer"
              className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-full border border-[#cbe6d2] bg-[#f0fbf3] py-2 text-xs font-extrabold text-[#128c46] dark:border-[#1e4d2e] dark:bg-[#0f2c1a] dark:text-[#4ade80]"
            >
              <WhatsAppIcon className="size-3" />
              Open in WhatsApp
            </a>
          ) : null}
        </div>

        <div className="rounded-2xl border border-[#d8c5f8] bg-[#faf7ff] p-4 shadow-2xs dark:border-[#432377] dark:bg-[#1a132c]">
          <div className="flex items-center gap-1.5">
            <Sparkles size={13} className="text-[#673ab7] dark:text-[#a78bfa]" />
            <p className="status-label text-[10px] text-[#5e35b1] dark:text-[#c4b5fd]">
              Why this lead fits
            </p>
          </div>

          <p className="mt-2 text-xs font-bold leading-relaxed text-[#2f1952] dark:text-white">
            {whyLeadFitsLine({
              company: lead.company,
              role: lead.role,
              listenerName: lead.listenerName || lead.source,
              outreachDirection: lead.outreachDirection,
            })}
          </p>

          <p className="mt-1 text-[11px] leading-relaxed text-[#594b6f] dark:text-[#d8b4fe]">
            {dash(lead.signalContext)}
          </p>

          {lead.signalQuote?.trim() ? (
            <blockquote className="mt-2 rounded-xl border border-[#e1d5f8] bg-white/80 px-2.5 py-2 text-[11px] dark:border-[#4a2e7c] dark:bg-[#281b45]">
              “{lead.signalQuote.trim()}”
            </blockquote>
          ) : (
            <p className="mt-2 text-[11px] text-[#594b6f] dark:text-[#d8b4fe]">Signal quote: ---</p>
          )}
          {/Grounded in \d+ of their group messages/i.test(lead.signalContext || '') ? (
            <p className="mt-1.5 text-[10px] font-bold text-[#5e35b1] dark:text-[#c4b5fd]">
              Strongest quote from multi-message Mind evidence — not a one-liner guess.
            </p>
          ) : null}

          <div className="mt-3 flex flex-wrap gap-1.5">
            <span className="rounded-full border border-[#e1d5f8] bg-white px-2.5 py-0.5 text-[9px] font-bold text-[#5e35b1] dark:border-[#4a2e7c] dark:bg-[#281b45] dark:text-[#d8b4fe]">
              ✓ {company}
            </span>
            <span className="rounded-full border border-[#e1d5f8] bg-white px-2.5 py-0.5 text-[9px] font-bold text-[#5e35b1] dark:border-[#4a2e7c] dark:bg-[#281b45] dark:text-[#d8b4fe]">
              ✓ {role}
            </span>
            <span className="rounded-full border border-[#e1d5f8] bg-white px-2.5 py-0.5 text-[9px] font-bold text-[#5e35b1] dark:border-[#4a2e7c] dark:bg-[#281b45] dark:text-[#d8b4fe]">
              ✓ Deal {deal}
            </span>
            {reasons.map((reason) => (
              <span
                key={reason}
                className="rounded-full border border-[#e1d5f8] bg-white px-2.5 py-0.5 text-[9px] font-bold text-[#5e35b1] dark:border-[#4a2e7c] dark:bg-[#281b45] dark:text-[#d8b4fe]"
              >
                ✓ {reason}
              </span>
            ))}
          </div>

          <p className="mt-2 text-[10px] text-[var(--muted)]">
            Score {typeof lead.intentScore === 'number' ? lead.intentScore : '---'}
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-white p-4 shadow-2xs dark:border-[#26262b] dark:bg-[#161619]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <FileText size={13} className="text-[var(--muted)] dark:text-[#8c8c9a]" />
              <p className="status-label text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">Notes</p>
            </div>
            <span className="rounded-full bg-[#f4eee3] px-2 py-0.5 text-[9px] font-bold dark:bg-[#242429]">
              {(lead.notes ?? []).length}
            </span>
          </div>

          <textarea
            value={noteText}
            onChange={(event) => setNoteText(event.target.value)}
            placeholder="Add a note for your team…"
            rows={2}
            className="mt-2.5 w-full resize-none rounded-xl border border-[var(--border)] bg-[#fffdfa] p-2 text-xs outline-none focus:border-[#f5a623] dark:border-[#2a2a32] dark:bg-[#131316]"
          />
          {error ? <p className="mt-1 text-[10px] text-red-600">{error}</p> : null}
          <div className="mt-1.5 flex justify-end">
            <button
              type="button"
              disabled={busy || !noteText.trim()}
              onClick={() => void saveNote()}
              className="rounded-full bg-[var(--ink)] px-3 py-1 text-[10px] font-black text-white disabled:opacity-40 dark:bg-white dark:text-[#0c0c0e]"
            >
              {busy ? 'Saving…' : 'Save note'}
            </button>
          </div>

          {(lead.notes ?? []).length > 0 ? (
            <div className="mt-3 space-y-2 border-t border-[var(--border)] pt-2.5 dark:border-[#242429]">
              {[...(lead.notes ?? [])].reverse().map((note) => (
                <div
                  key={note.id}
                  className="rounded-xl bg-[#fff9ea] p-2.5 text-xs dark:border dark:border-[#4a3915] dark:bg-[#241c0e]"
                >
                  <div className="flex items-center justify-between text-[10px] font-bold text-[#805b00] dark:text-[#fde047]">
                    <span>{note.author}</span>
                    <span className="font-normal text-[var(--muted)] dark:text-[#8c8c9a]">
                      {formatNoteTime(note.time)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[#4a3b1d] dark:text-zinc-200">
                    {note.text}
                  </p>
                </div>
              ))}
            </div>
          ) : null}

          <p className="mt-3 text-center text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">
            From listener: <strong>{listener}</strong> · {shortDate(lead.timestamp)}
          </p>
        </div>
      </div>
    </aside>
  )
}

function formatNoteTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}
