'use client'

import Link from 'next/link'
import { FileCode2, Plus, Radio, Target } from 'lucide-react'
import useSWR from 'swr'
import { Shell } from '@/components/signalroom/shell'
import { WhatsAppIcon, TelegramIcon } from '@/components/signalroom/channel-icons'
import { hostnameLabel } from '@/components/signalroom/ui'

type DashboardPayload = {
  workspace: { id: string; name: string; websiteUrl: string; status: string } | null
  listeners: Array<{
    id: string
    slug: string
    name: string
    channel: 'whatsapp' | 'telegram'
    groupName?: string
    status: string
  }>
  leads: Array<{ id: string }>
  targeting: Array<{ id: string }>
}

async function fetchDashboard(url: string): Promise<DashboardPayload> {
  const response = await fetch(url)
  const payload: unknown = await response.json()
  if (typeof payload !== 'object' || payload === null || !('data' in payload) || !payload.data) {
    return { workspace: null, listeners: [], leads: [], targeting: [] }
  }
  return payload.data as DashboardPayload
}

export default function DashboardPage() {
  const { data, isLoading } = useSWR('/api/workspace', fetchDashboard)
  const workspace = data?.workspace ?? null
  const listeners = data?.listeners ?? []
  const leads = data?.leads ?? []
  const targetingCount = data?.targeting?.length ?? 0

  return (
    <Shell>
      <div className="flex h-full flex-col overflow-y-auto">
        <header className="border-b border-[var(--border)] px-6 py-5 dark:border-[#222226]">
          <p className="status-label text-[10px] text-[var(--muted)]">Overview</p>
          <h1 className="mt-1 text-2xl font-black tracking-tight">
            {workspace?.name ?? (isLoading ? 'Loading…' : 'No workspace yet')}
          </h1>
          <p className="mt-1 text-xs text-[var(--muted)]">
            {workspace
              ? hostnameLabel(workspace.websiteUrl)
              : 'Generate a workspace from your product URL to start listening.'}
          </p>
        </header>

        <div className="mx-auto w-full max-w-5xl space-y-6 px-6 py-6">
          {!workspace && !isLoading ? (
            <div className="rounded-2xl border border-dashed border-[var(--border)] px-6 py-10 text-center">
              <p className="text-sm font-bold">Create your first workspace</p>
              <p className="mt-1 text-xs text-[var(--muted)]">
                We’ll crawl the site, draft hire-level docs, and set targeting defaults.
              </p>
              <Link
                href="/onboarding"
                className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[var(--ink)] px-4 py-2 text-xs font-black text-white dark:bg-white dark:text-[#111114]"
              >
                <Plus size={13} /> New workspace
              </Link>
            </div>
          ) : null}

          {workspace ? (
            <>
              <div className="grid gap-3 sm:grid-cols-3">
                <Stat label="Listeners" value={String(listeners.length)} href="/listen/new" />
                <Stat label="Leads" value={String(leads.length)} href="/inbox" />
                <Stat label="Targeting scopes" value={String(targetingCount)} href="/targeting" />
              </div>

              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-black">Listeners</h2>
                  <Link
                    href="/listen/new"
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--muted)] hover:text-[var(--ink)]"
                  >
                    <Plus size={12} /> Add
                  </Link>
                </div>
                {listeners.length === 0 ? (
                  <EmptyRow
                    icon={<Radio size={14} />}
                    title="No listeners yet"
                    copy="Connect WhatsApp or Telegram and pick a group to watch."
                    href="/listen/new"
                    cta="New listener"
                  />
                ) : (
                  <ul className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-white dark:divide-[#222226] dark:border-[#222226] dark:bg-[#161619]">
                    {listeners.map((listener) => (
                      <li key={listener.id}>
                        <Link
                          href={`/listen/${listener.slug}`}
                          className="flex items-center gap-3 px-4 py-3 transition hover:bg-[#fffaf0] dark:hover:bg-[#1a1a20]"
                        >
                          {listener.channel === 'telegram' ? (
                            <TelegramIcon className="size-4" />
                          ) : (
                            <WhatsAppIcon className="size-4" />
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-black">{listener.name}</p>
                            <p className="truncate text-[10px] text-[var(--muted)]">
                              {listener.groupName ?? listener.channel} · {listener.status}
                            </p>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="grid gap-3 sm:grid-cols-2">
                <QuickLink
                  href="/docs"
                  icon={<FileCode2 size={14} />}
                  title="Project docs"
                  copy="Review the crawl brief and fill gaps."
                />
                <QuickLink
                  href="/targeting"
                  icon={<Target size={14} />}
                  title="Targeting"
                  copy="Who to engage — and who to skip."
                />
              </section>
            </>
          ) : null}
        </div>
      </div>
    </Shell>
  )
}

function Stat({ label, value, href }: { label: string; value: string; href: string }) {
  return (
    <Link
      href={href}
      className="rounded-2xl border border-[var(--border)] bg-white px-4 py-3 dark:border-[#222226] dark:bg-[#161619]"
    >
      <p className="text-[10px] font-bold uppercase tracking-wide text-[var(--muted)]">{label}</p>
      <p className="mt-1 text-2xl font-black">{value}</p>
    </Link>
  )
}

function EmptyRow({
  icon,
  title,
  copy,
  href,
  cta,
}: {
  icon: React.ReactNode
  title: string
  copy: string
  href: string
  cta: string
}) {
  return (
    <div className="rounded-2xl border border-dashed border-[var(--border)] px-4 py-6 text-center">
      <div className="mx-auto flex size-8 items-center justify-center rounded-full bg-[#fff3d6] text-[var(--ink)] dark:bg-[#242428]">
        {icon}
      </div>
      <p className="mt-2 text-xs font-black">{title}</p>
      <p className="mt-1 text-[11px] text-[var(--muted)]">{copy}</p>
      <Link href={href} className="mt-3 inline-block text-[11px] font-bold underline-offset-2 hover:underline">
        {cta}
      </Link>
    </div>
  )
}

function QuickLink({
  href,
  icon,
  title,
  copy,
}: {
  href: string
  icon: React.ReactNode
  title: string
  copy: string
}) {
  return (
    <Link
      href={href}
      className="rounded-2xl border border-[var(--border)] bg-white px-4 py-4 transition hover:border-[var(--ink)]/20 dark:border-[#222226] dark:bg-[#161619]"
    >
      <div className="flex items-center gap-2 text-xs font-black">
        {icon}
        {title}
      </div>
      <p className="mt-1 text-[11px] text-[var(--muted)]">{copy}</p>
    </Link>
  )
}
