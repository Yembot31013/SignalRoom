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
import { ProfileAvatar } from '@/components/ui/profile-avatar'
import { WhatsAppIcon, TelegramIcon } from '@/components/signalroom/channel-icons'
import { readApiEnvelope } from '@/lib/http/envelope'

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
  const phone = lead.phone || lead.handle || ''
  const ChannelIcon = lead.channel === 'telegram' ? TelegramIcon : WhatsAppIcon

  async function copyPhone() {
    if (!phone) return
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
    <aside className="relative hidden min-w-0 w-full flex-col border-l border-[var(--border)] bg-[#fffcf7] dark:border-[#222226] dark:bg-[#111114] lg:flex">
      <div className="flex shrink-0 items-center justify-between border-b border-[var(--border)] px-4 py-3.5 dark:border-[#222226]">
        <div className="flex items-center gap-2">
          <ShieldCheck size={15} className="text-[#3e8a1d] dark:text-[#4ade80]" />
          <h3 className="text-[10px] font-bold uppercase tracking-wide text-[var(--muted)]">
            Lead Info
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close lead info"
          className="flex size-6 items-center justify-center rounded-full text-[var(--muted)] hover:bg-[#f2ece1] hover:text-[var(--ink)] dark:hover:bg-[#202026] dark:hover:text-white"
        >
          <X size={14} />
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 custom-scrollbar">
        <div className="rounded-2xl border border-[var(--border)] bg-white p-4 shadow-2xs dark:border-[#26262b] dark:bg-[#161619]">
          <div className="flex items-start gap-3">
            <ProfileAvatar name={lead.name} avatarUrl={lead.avatarUrl} size="lg" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-black">{lead.name}</p>
              {lead.role ? (
                <p className="truncate text-xs text-[var(--muted)]">{lead.role}</p>
              ) : null}
              {lead.company ? (
                <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] font-bold">
                  <Building2 size={12} className="shrink-0 text-[var(--muted)]" />
                  {lead.company}
                </p>
              ) : null}
            </div>
          </div>

          {(lead.bio || lead.profileAbout) ? (
            <p className="mt-3 text-xs leading-relaxed text-[#524c43] dark:text-zinc-400">
              {lead.bio || lead.profileAbout}
            </p>
          ) : null}

          {phone ? (
            <div className="mt-3.5 flex items-center justify-between rounded-xl bg-[#f8f4ec] p-2.5 text-xs dark:bg-[#1c1c22]">
              <div className="min-w-0">
                <span className="block text-[9px] font-bold uppercase tracking-wider text-[var(--muted)]">
                  Direct contact
                </span>
                <span className="block truncate font-mono text-[11px] font-bold">{phone}</span>
              </div>
              <button
                type="button"
                onClick={() => void copyPhone()}
                className="flex size-7 items-center justify-center rounded-lg bg-white text-[var(--muted)] shadow-2xs hover:text-[var(--ink)] dark:bg-[#25252c]"
                title="Copy"
              >
                {copied ? <Check size={12} className="text-[#356e18]" /> : <Copy size={12} />}
              </button>
            </div>
          ) : null}

          {lead.channel === 'whatsapp' && phone ? (
            <a
              href={`https://wa.me/${phone.replace(/\D/g, '')}`}
              target="_blank"
              rel="noreferrer"
              className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-full border border-[#cbe6d2] bg-[#f0fbf3] py-2 text-xs font-extrabold text-[#128c46] dark:border-[#1e4d2e] dark:bg-[#0f2c1a] dark:text-[#4ade80]"
            >
              <ChannelIcon className="size-3" />
              Open in WhatsApp
            </a>
          ) : null}
        </div>

        <div className="rounded-2xl border border-[#d8c5f8] bg-[#faf7ff] p-4 shadow-2xs dark:border-[#432377] dark:bg-[#1a132c]">
          <div className="flex items-center gap-1.5">
            <Sparkles size={13} className="text-[#673ab7] dark:text-[#a78bfa]" />
            <p className="text-[10px] font-bold uppercase tracking-wide text-[#5e35b1] dark:text-[#c4b5fd]">
              Why this lead fits
            </p>
          </div>
          {lead.outreachDirection ? (
            <p className="mt-2 text-xs font-bold leading-relaxed text-[#2f1952] dark:text-white">
              {lead.outreachDirection}
            </p>
          ) : null}
          {lead.signalContext ? (
            <p className="mt-1 text-[11px] leading-relaxed text-[#594b6f] dark:text-[#d8b4fe]">
              {lead.signalContext}
            </p>
          ) : null}
          {lead.signalQuote ? (
            <blockquote className="mt-2 rounded-xl border border-[#e1d5f8] bg-white/80 px-2.5 py-2 text-[11px] dark:border-[#4a2e7c] dark:bg-[#281b45]">
              “{lead.signalQuote}”
            </blockquote>
          ) : null}
          {(lead.reasons ?? []).length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {lead.reasons!.map((reason) => (
                <span
                  key={reason}
                  className="rounded-full border border-[#e1d5f8] bg-white px-2.5 py-0.5 text-[9px] font-bold text-[#5e35b1] dark:border-[#4a2e7c] dark:bg-[#281b45] dark:text-[#d8b4fe]"
                >
                  ✓ {reason}
                </span>
              ))}
            </div>
          ) : null}
          {typeof lead.intentScore === 'number' ? (
            <p className="mt-2 text-[10px] text-[var(--muted)]">Score {lead.intentScore}</p>
          ) : null}
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-white p-4 shadow-2xs dark:border-[#26262b] dark:bg-[#161619]">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <FileText size={13} className="text-[var(--muted)]" />
              <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--muted)]">
                Notes
              </p>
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
                    <span className="font-normal text-[var(--muted)]">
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
          {lead.listenerName || lead.source ? (
            <p className="mt-3 text-center text-[10px] text-[var(--muted)]">
              From listener: <strong>{lead.listenerName || lead.source}</strong>
            </p>
          ) : null}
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
