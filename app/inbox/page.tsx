'use client'

import React, { useMemo, useState, useEffect, useRef, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  Building2,
  ChevronDown,
  ExternalLink,
  FileText,
  Paperclip,
  PanelRight,
  PanelRightClose,
  Search,
  Send,
  UserRound,
  X,
  Sparkles,
  Phone,
  MessageSquare,
  MessageSquareDot,
  Inbox,
  SendHorizontal,
  Check,
  CheckCheck,
  Star,
  Flame,
  Clock,
  ArrowUpRight,
  Copy,
  Plus,
  Lock,
  Tag,
  Filter,
  Bot,
  CalendarClock,
  RotateCcw,
  CheckCircle2,
  ShieldCheck,
  Zap,
  Calendar,
  AlertCircle,
  ThumbsUp,
  ThumbsDown,
  Info,
} from 'lucide-react'
import { Shell } from '@/components/signalroom/shell'
import {
  leads as initialLeads,
  listeners,
  type Lead,
  type InboxFilterTab,
  type ThreadLabel,
  type ThreadMessage,
  type AiAgentReview,
  INBOX_TAB_EVENT,
  emitInboxTab,
} from '@/components/signalroom/data'
import { WhatsAppIcon, TelegramIcon } from '@/components/signalroom/channel-icons'

type ComposerTab = 'reply' | 'agent-review' | 'note'

const statusFilterOptions: Array<{ id: 'all' | ThreadLabel; label: string }> = [
  { id: 'all', label: 'All Statuses' },
  { id: 'Hot', label: '🔥 Hot' },
  { id: 'Reply scheduled', label: '⚡ Reply scheduled' },
  { id: 'Demo Booked', label: '📅 Demo Booked' },
  { id: 'Needs reply', label: '💬 Needs reply' },
  { id: 'Got reply', label: '📥 Got reply' },
  { id: 'Out of office', label: '🌴 Out of office' },
  { id: 'Not interested', label: '🚫 Not interested' },
]

function InboxContent() {
  const router = useRouter()
  const searchParams = useSearchParams()

  const getInitialTab = (): InboxFilterTab => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search).get('tab')
      if (p === 'sent') return 'sent'
      if (p === 'got-reply') return 'got-reply'
      return 'needs-reply'
    }
    const tabParam = searchParams.get('tab')
    return tabParam === 'sent' ? 'sent' : tabParam === 'got-reply' ? 'got-reply' : 'needs-reply'
  }

  const [leadsList, setLeadsList] = useState<Lead[]>(initialLeads)
  const [selectedId, setSelectedId] = useState<string>(initialLeads[0]?.id || '')
  const [searchQuery, setSearchQuery] = useState('')
  const [activeTab, setActiveTab] = useState<InboxFilterTab>(getInitialTab)
  const [statusFilter, setStatusFilter] = useState<'all' | ThreadLabel>('all')
  const [sourceFilter, setSourceFilter] = useState('all')
  const [sourceMenuOpen, setSourceMenuOpen] = useState(false)
  const [statusMenuOpen, setStatusMenuOpen] = useState(false)
  const [threadStatusDropdownOpen, setThreadStatusDropdownOpen] = useState(false)
  const [detailsOpen, setDetailsOpen] = useState(true)

  // Composer & Review state
  const [composerTab, setComposerTab] = useState<ComposerTab>('reply')
  const [draft, setDraft] = useState('')
  const [agentInstruction, setAgentInstruction] = useState('')
  const [isAgentThinking, setIsAgentThinking] = useState(false)
  const [newNoteText, setNewNoteText] = useState('')
  const [copiedPhone, setCopiedPhone] = useState(false)
  const [hotFeedbackGiven, setHotFeedbackGiven] = useState<Record<string, 'yes' | 'no'>>({})
  const [showAttachmentAlert, setShowAttachmentAlert] = useState(false)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const sourceDropdownRef = useRef<HTMLDivElement>(null)
  const statusFilterRef = useRef<HTMLDivElement>(null)
  const threadStatusRef = useRef<HTMLDivElement>(null)

  // Listen to tab events from sidebar or popstate
  useEffect(() => {
    const handleTabEvent = (e: any) => {
      if (e.detail && e.detail !== activeTab) {
        setActiveTab(e.detail)
      }
    }
    const handlePopState = () => {
      const p = new URLSearchParams(window.location.search).get('tab')
      const target: InboxFilterTab =
        p === 'sent' ? 'sent' : p === 'got-reply' ? 'got-reply' : 'needs-reply'
      setActiveTab(target)
    }

    window.addEventListener(INBOX_TAB_EVENT as any, handleTabEvent)
    window.addEventListener('popstate', handlePopState)
    return () => {
      window.removeEventListener(INBOX_TAB_EVENT as any, handleTabEvent)
      window.removeEventListener('popstate', handlePopState)
    }
  }, [activeTab])

  // Sync activeTab with searchParams changes
  useEffect(() => {
    const tabParam = searchParams.get('tab')
    if (tabParam === 'sent' && activeTab !== 'sent') {
      setActiveTab('sent')
    } else if (tabParam === 'got-reply' && activeTab !== 'got-reply') {
      setActiveTab('got-reply')
    } else if ((!tabParam || tabParam === 'needs-reply') && activeTab !== 'needs-reply') {
      setActiveTab('needs-reply')
    }
  }, [searchParams])

  // Handle Tab Switch & emit synchronization event to sidebar
  const handleTabSwitch = (tab: InboxFilterTab) => {
    setActiveTab(tab)
    emitInboxTab(tab)
    const url = tab === 'needs-reply' ? '/inbox' : `/inbox?tab=${tab}`
    window.history.pushState(null, '', url)
  }

  // Close dropdowns on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (sourceDropdownRef.current && !sourceDropdownRef.current.contains(e.target as Node)) {
        setSourceMenuOpen(false)
      }
      if (statusFilterRef.current && !statusFilterRef.current.contains(e.target as Node)) {
        setStatusMenuOpen(false)
      }
      if (threadStatusRef.current && !threadStatusRef.current.contains(e.target as Node)) {
        setThreadStatusDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Selected lead
  const selectedLead = useMemo(() => {
    return leadsList.find((l) => l.id === selectedId) || leadsList[0]
  }, [leadsList, selectedId])

  // Sync draft when selected lead changes
  useEffect(() => {
    if (selectedLead) {
      setDraft(selectedLead.currentDraft || '')
    }
  }, [selectedLead?.id])

  // Scroll to bottom on message updates
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [selectedLead?.id, selectedLead?.messages?.length])

  // Counts for the 3 tabs (Needs reply, Got reply, Sent - NO "All" tab)
  const tabCounts = useMemo(() => {
    return {
      'needs-reply': leadsList.filter((l) => l.inboxStatus === 'needs-reply').length,
      'got-reply': leadsList.filter((l) => l.inboxStatus === 'got-reply').length,
      sent: leadsList.filter((l) => l.inboxStatus === 'sent').length,
    }
  }, [leadsList])

  // Filtered leads
  const filteredLeads = useMemo(() => {
    return leadsList.filter((lead) => {
      // Tab filter
      if (lead.inboxStatus !== activeTab) return false

      // Source filter
      if (sourceFilter !== 'all' && lead.listener !== sourceFilter) return false

      // Conversion status filter
      if (statusFilter !== 'all' && lead.threadLabel !== statusFilter) return false

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const matchesName = lead.name.toLowerCase().includes(q)
        const matchesCompany = lead.company.toLowerCase().includes(q)
        const matchesRole = lead.role.toLowerCase().includes(q)
        const matchesPreview = lead.preview.toLowerCase().includes(q)
        const matchesListener = lead.listener.toLowerCase().includes(q)
        if (!matchesName && !matchesCompany && !matchesRole && !matchesPreview && !matchesListener) {
          return false
        }
      }

      return true
    })
  }, [leadsList, activeTab, sourceFilter, statusFilter, searchQuery])

  // Keep selected lead valid
  useEffect(() => {
    if (filteredLeads.length > 0 && !filteredLeads.some((l) => l.id === selectedId)) {
      setSelectedId(filteredLeads[0].id)
    }
  }, [filteredLeads, selectedId])

  // Toggle starred
  const toggleStarred = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation()
    setLeadsList((prev) =>
      prev.map((lead) => (lead.id === id ? { ...lead, starred: !lead.starred } : lead))
    )
  }

  // Handle select lead
  const handleSelectLead = (lead: Lead) => {
    setSelectedId(lead.id)
    if (lead.unread) {
      setLeadsList((prev) =>
        prev.map((l) => (l.id === lead.id ? { ...l, unread: false } : l))
      )
    }
  }

  // Change thread label (e.g. Hot, Reply scheduled, Demo Booked)
  const changeThreadLabel = (newLabel: ThreadLabel) => {
    if (!selectedLead) return
    setLeadsList((prev) =>
      prev.map((l) => (l.id === selectedLead.id ? { ...l, threadLabel: newLabel } : l))
    )
    setThreadStatusDropdownOpen(false)
  }

  // Send message now
  const handleSendNow = () => {
    if (!draft.trim() || !selectedLead) return

    const now = new Date()
    const timeString = `Today, ${now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`

    const newMessage: ThreadMessage = {
      id: `m_${Date.now()}`,
      sender: 'me',
      text: draft.trim(),
      time: timeString,
      status: 'delivered',
    }

    setLeadsList((prev) =>
      prev.map((lead) => {
        if (lead.id === selectedLead.id) {
          return {
            ...lead,
            inboxStatus: 'sent',
            threadLabel: lead.threadLabel === 'Hot' ? 'Hot' : 'Sent',
            preview: draft.trim(),
            currentDraft: '',
            autoReplyScheduled: undefined,
            messages: [...lead.messages, newMessage],
            timeAgo: 'just now',
          }
        }
        return lead
      })
    )
  }

  // Talk to thread AI Agent (The user's employee review feature!)
  const handleTalkToAgent = () => {
    if (!agentInstruction.trim() || !selectedLead) return

    const instruction = agentInstruction.trim()
    setAgentInstruction('')
    setIsAgentThinking(true)

    setTimeout(() => {
      // Generate intelligent agent response & update the draft
      let agentReply = ''
      let newDraft = selectedLead.currentDraft || draft

      if (
        instruction.toLowerCase().includes('free') ||
        instruction.toLowerCase().includes('offer') ||
        instruction.toLowerCase().includes('pilot')
      ) {
        agentReply = `I've updated our response to offer a complimentary 1-month pilot for ${selectedLead.company}'s dispatchers and highlighted zero onboarding friction.`
        newDraft = `Hi ${selectedLead.name.split(' ')[0]}, to make this an easy decision for ${selectedLead.company}, we'd love to offer you a complimentary 1-month pilot for all your dispatchers with full onboarding support.\n\nLet's get your dispatchers set up on a quick 10-minute walkthrough: https://cal.com/kilobusiness/demo`
      } else if (
        instruction.toLowerCase().includes('calendar') ||
        instruction.toLowerCase().includes('demo') ||
        instruction.toLowerCase().includes('link')
      ) {
        agentReply = `Added our direct Cal.com booking link (https://cal.com/kilobusiness/demo) and framed it as a low-friction 10-minute setup.`
        newDraft = `${newDraft}\n\nPick a quick 10-minute slot on my calendar: https://cal.com/kilobusiness/demo`
      } else {
        agentReply = `Got it! I adjusted our angle to: "${instruction}". I've updated the draft message accordingly.`
        newDraft = `Hi ${selectedLead.name.split(' ')[0]}, ${instruction} Our team inbox allows all your dispatchers to coordinate smoothly without dropping customer orders.\n\nHappy to share a 10-minute live preview: https://cal.com/kilobusiness/demo`
      }

      const reviewItem: AiAgentReview = {
        id: `r_${Date.now()}`,
        instruction,
        response: agentReply,
        time: 'Just now',
        updatedDraft: newDraft,
      }

      setDraft(newDraft)
      setIsAgentThinking(false)

      setLeadsList((prev) =>
        prev.map((l) => {
          if (l.id === selectedLead.id) {
            return {
              ...l,
              currentDraft: newDraft,
              aiAgentReviews: [...(l.aiAgentReviews || []), reviewItem],
            }
          }
          return l
        })
      )
    }, 700)
  }

  // Add internal team note
  const handleAddNote = () => {
    if (!newNoteText.trim() || !selectedLead) return

    const now = new Date()
    const timeString = `Today, ${now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`

    const newNote = {
      id: `n_${Date.now()}`,
      author: 'Yusuf Bello',
      text: newNoteText.trim(),
      time: timeString,
    }

    const noteMessage: ThreadMessage = {
      id: `msg_note_${Date.now()}`,
      sender: 'note',
      text: newNoteText.trim(),
      time: timeString,
      authorName: 'Yusuf Bello',
    }

    setLeadsList((prev) =>
      prev.map((l) => {
        if (l.id === selectedLead.id) {
          return {
            ...l,
            notes: [newNote, ...l.notes],
            messages: [...l.messages, noteMessage],
          }
        }
        return l
      })
    )
    setNewNoteText('')
  }

  // Copy phone number
  const handleCopyPhone = () => {
    if (!selectedLead?.phone) return
    navigator.clipboard?.writeText(selectedLead.phone)
    setCopiedPhone(true)
    setTimeout(() => setCopiedPhone(false), 2000)
  }

  return (
    <div className="relative flex h-full w-full min-h-0 min-w-0 flex-1 overflow-hidden bg-[#fffdf8] dark:bg-[#0c0c0e] text-[var(--ink)] dark:text-[#f4f4f6]">
      {/* ============================================================ */}
      {/* COLUMN 1: LEFT CONVERSATION LIST (320px - 340px)             */}
      {/* ============================================================ */}
      <aside className="flex h-full min-h-0 w-[320px] shrink-0 flex-col border-r border-[var(--border)] dark:border-[#222226] bg-[#fffcf6] dark:bg-[#111114] 2xl:w-[340px]">
        {/* Header & Source Filter */}
        <div className="shrink-0 border-b border-[var(--border)] dark:border-[#222226] p-3.5">
          <div className="flex items-center justify-between">
            <span className="status-label text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">Mailbox / Leads</span>
            <span className="rounded-full bg-[#f2ecdf] dark:bg-[#202026] px-2 py-0.2 text-[10px] font-extrabold text-[var(--ink)] dark:text-zinc-200">
              {leadsList.length} total
            </span>
          </div>

          <div className="mt-1 flex items-baseline justify-between">
            <h1 className="text-lg font-black tracking-tight text-[var(--ink)] dark:text-white">Inbox</h1>
            <span className="text-[11px] font-medium text-[var(--muted)] dark:text-[#8c8c9a]">
              {filteredLeads.length} {filteredLeads.length === 1 ? 'thread' : 'threads'}
            </span>
          </div>

          {/* Campaign / Listener Source Filter */}
          <div className="relative mt-2" ref={sourceDropdownRef}>
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={sourceMenuOpen}
              onClick={() => setSourceMenuOpen((o) => !o)}
              className="flex w-full items-center justify-between rounded-xl border border-[var(--border)] dark:border-[#2a2a30] bg-white dark:bg-[#161619] px-3 py-1.5 text-left shadow-2xs transition hover:border-[#d9cfbe] hover:bg-[#fffefb] dark:hover:bg-[#1c1c22] focus:outline-none"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[9px] font-bold uppercase tracking-wider text-[var(--muted)] dark:text-[#767682]">
                  Campaign:
                </span>
                <span className="block truncate text-xs font-black text-[var(--ink)] dark:text-white">
                  {sourceFilter === 'all' ? 'All' : sourceFilter}
                </span>
              </div>
              <ChevronDown size={12} className="text-[var(--muted)] dark:text-[#8c8c9a] shrink-0" />
            </button>

            {sourceMenuOpen && (
              <div
                role="listbox"
                className="absolute left-0 right-0 z-30 mt-1 overflow-hidden rounded-xl border border-[var(--border)] dark:border-[#2a2a30] bg-white dark:bg-[#161619] p-1.5 shadow-xl ring-1 ring-black/5"
              >
                <button
                  type="button"
                  onClick={() => {
                    setSourceFilter('all')
                    setSourceMenuOpen(false)
                  }}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-bold ${
                    sourceFilter === 'all'
                      ? 'bg-[#fff4c9] dark:bg-[#282010] text-[var(--ink)] dark:text-[#ffc93c]'
                      : 'hover:bg-[#fffaf0] dark:hover:bg-[#202026] text-[var(--ink)] dark:text-zinc-200'
                  }`}
                >
                  <span>All Listeners</span>
                  <span className="rounded-full bg-white/80 dark:bg-[#242429] px-1.5 py-0.2 text-[9px] font-bold text-[var(--ink)] dark:text-zinc-300">
                    {leadsList.length}
                  </span>
                </button>
                {listeners.map((listener) => {
                  const count = leadsList.filter((l) => l.listener === listener.name).length
                  return (
                    <button
                      key={listener.slug}
                      type="button"
                      onClick={() => {
                        setSourceFilter(listener.name)
                        setSourceMenuOpen(false)
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs ${
                        sourceFilter === listener.name
                          ? 'bg-[#fff4c9] dark:bg-[#282010] font-black text-[var(--ink)] dark:text-[#ffc93c]'
                          : 'hover:bg-[#fffaf0] dark:hover:bg-[#202026] text-[var(--ink)] dark:text-zinc-200'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`size-2 shrink-0 rounded-full ${listener.dot}`} />
                        <span className="truncate">{listener.name}</span>
                      </div>
                      <span className="rounded-full bg-[#f4eee3] dark:bg-[#242429] px-1.5 py-0.2 text-[9px] font-bold text-[var(--ink)] dark:text-zinc-300">
                        {count}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {/* Search Input */}
          <div className="relative mt-2">
            <Search size={13} className="absolute left-3 top-2 text-[var(--muted)] dark:text-[#767682]" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, company..."
              className="w-full rounded-full border border-[var(--border)] dark:border-[#2a2a30] bg-white dark:bg-[#161619] py-1.5 pl-8 pr-6 text-xs text-[var(--ink)] dark:text-white placeholder-[var(--muted)] outline-none shadow-2xs transition focus:border-[#d9cfbe]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1.5 flex size-4 items-center justify-center rounded-full bg-[#eee7db] dark:bg-[#25252c] text-[var(--muted)] hover:bg-[#dfd7c9]"
              >
                <X size={10} />
              </button>
            )}
          </div>

          {/* TAB BAR */}
          <div className="mt-2.5 flex items-center gap-1 rounded-xl bg-[#ece5d8] dark:bg-[#1c1c22] p-1">
            {/* Tab 1: Needs reply */}
            <button
              type="button"
              onClick={() => handleTabSwitch('needs-reply')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition whitespace-nowrap ${
                activeTab === 'needs-reply'
                  ? 'flex-1 bg-white dark:bg-[#282832] px-2.5 text-xs font-black text-[#7a5400] dark:text-[#ffc93c] shadow-xs'
                  : 'px-2.5 text-xs font-medium text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
              }`}
              title="Needs reply"
            >
              <MessageSquareDot
                size={14}
                className={activeTab === 'needs-reply' ? 'text-[#e5a01d]' : 'text-[var(--muted)]'}
              />
              {activeTab === 'needs-reply' && <span>Needs reply</span>}
              <span
                className={`rounded-full px-1.5 py-0.2 text-[9px] font-black ${
                  activeTab === 'needs-reply'
                    ? 'bg-[#ffe8b3] dark:bg-[#382b0e] text-[#7d5600] dark:text-[#ffc93c]'
                    : 'bg-white/70 dark:bg-white/10 text-[var(--muted)] dark:text-zinc-400'
                }`}
              >
                {tabCounts['needs-reply']}
              </span>
            </button>

            {/* Tab 2: Got reply */}
            <button
              type="button"
              onClick={() => handleTabSwitch('got-reply')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition whitespace-nowrap ${
                activeTab === 'got-reply'
                  ? 'flex-1 bg-white dark:bg-[#282832] px-2.5 text-xs font-black text-[#0277bd] dark:text-sky-400 shadow-xs'
                  : 'px-2.5 text-xs font-medium text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
              }`}
              title="Got reply"
            >
              <Inbox
                size={14}
                className={activeTab === 'got-reply' ? 'text-[#0277bd]' : 'text-[var(--muted)]'}
              />
              {activeTab === 'got-reply' && <span>Got reply</span>}
              <span
                className={`rounded-full px-1.5 py-0.2 text-[9px] font-black ${
                  activeTab === 'got-reply'
                    ? 'bg-[#d8f0fb] dark:bg-[#122833] text-[#1f6f8b] dark:text-sky-300'
                    : 'bg-white/70 dark:bg-white/10 text-[var(--muted)] dark:text-zinc-400'
                }`}
              >
                {tabCounts['got-reply']}
              </span>
            </button>

            {/* Tab 3: Sent */}
            <button
              type="button"
              onClick={() => handleTabSwitch('sent')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition whitespace-nowrap ${
                activeTab === 'sent'
                  ? 'flex-1 bg-white dark:bg-[#282832] px-2.5 text-xs font-black text-[var(--ink)] dark:text-white shadow-xs'
                  : 'px-2.5 text-xs font-medium text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
              }`}
              title="Sent"
            >
              <SendHorizontal
                size={14}
                className={activeTab === 'sent' ? 'text-[var(--ink)] dark:text-white' : 'text-[var(--muted)]'}
              />
              {activeTab === 'sent' && <span>Sent</span>}
              <span
                className={`rounded-full px-1.5 py-0.2 text-[9px] font-black ${
                  activeTab === 'sent'
                    ? 'bg-[#f0ece4] dark:bg-[#303038] text-[var(--ink)] dark:text-white'
                    : 'bg-white/70 dark:bg-white/10 text-[var(--muted)] dark:text-zinc-400'
                }`}
              >
                {tabCounts['sent']}
              </span>
            </button>
          </div>

          {/* Quick Conversion Filter (Hot, Reply scheduled, Demo booked, etc.) */}
          <div className="relative mt-2" ref={statusFilterRef}>
            <div className="flex items-center justify-between text-[11px]">
              <button
                type="button"
                onClick={() => setStatusMenuOpen((o) => !o)}
                className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white"
              >
                <Tag size={11} />
                <span>Status:</span>
                <span className="font-black text-[var(--ink)] dark:text-white">
                  {statusFilterOptions.find((o) => o.id === statusFilter)?.label || 'All'}
                </span>
                <ChevronDown size={11} />
              </button>
              {statusFilter !== 'all' && (
                <button
                  onClick={() => setStatusFilter('all')}
                  className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white"
                >
                  Clear
                </button>
              )}
            </div>

            {statusMenuOpen && (
              <div className="absolute left-0 right-0 z-30 mt-1 overflow-hidden rounded-xl border border-[var(--border)] dark:border-[#2a2a30] bg-white dark:bg-[#161619] p-1 shadow-lg ring-1 ring-black/5">
                {statusFilterOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setStatusFilter(opt.id)
                      setStatusMenuOpen(false)
                    }}
                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs ${
                      statusFilter === opt.id
                        ? 'bg-[#fff4c9] dark:bg-[#282010] font-black text-[var(--ink)] dark:text-[#ffc93c]'
                        : 'hover:bg-[#fffaf0] dark:hover:bg-[#202026] text-[var(--ink)] dark:text-zinc-200'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {statusFilter === opt.id && <span className="text-[10px]">✓</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Conversation Cards List */}
        <div className="min-h-0 flex-1 overflow-y-auto p-2.5 custom-scrollbar">
          {filteredLeads.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-6 text-center">
              <div className="flex size-10 items-center justify-center rounded-xl bg-[#f4eee3] dark:bg-[#1f1f24] text-[var(--muted)] dark:text-[#8c8c9a]">
                <Search size={16} />
              </div>
              <p className="mt-2 text-xs font-black text-[var(--ink)] dark:text-white">No threads found</p>
              <p className="mt-0.5 text-[11px] text-[var(--muted)] dark:text-[#8c8c9a]">Try selecting another tab or filter.</p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('')
                  setStatusFilter('all')
                  setSourceFilter('all')
                }}
                className="mt-2.5 rounded-full bg-[var(--ink)] dark:bg-white dark:text-[#0c0c0e] px-3 py-1 text-[10px] font-bold text-white shadow-xs"
              >
                Reset filters
              </button>
            </div>
          ) : (
            filteredLeads.map((lead) => {
              const isSelected = selectedLead?.id === lead.id
              const ChannelIcon = lead.channel === 'whatsapp' ? WhatsAppIcon : TelegramIcon
              const channelColor = lead.channel === 'whatsapp' ? 'text-[#25D366]' : 'text-[#229ED9]'

              return (
                <div
                  key={lead.id}
                  onClick={() => handleSelectLead(lead)}
                  className={`group relative mb-2 cursor-pointer rounded-xl border p-3.5 transition duration-150 ${
                    isSelected
                      ? 'border-[#f5a623] bg-[#fffdf5] dark:bg-[#201d14] shadow-xs ring-1 ring-[#f5a623]/30'
                      : 'border-[var(--border)] dark:border-[#242429] bg-white dark:bg-[#161619] hover:border-[#d6cbbc] dark:hover:border-[#383840] hover:shadow-2xs'
                  }`}
                >
                  {isSelected && (
                    <span className="absolute left-1 top-3.5 bottom-3.5 w-1 rounded-full bg-[#f5a623]" />
                  )}

                  <div className="flex items-start gap-2.5">
                    {/* Avatar */}
                    <div className="relative shrink-0">
                      <div
                        className={`flex size-9 items-center justify-center rounded-xl text-[11px] font-black text-[var(--ink)] ${lead.tone} ring-2 ring-white dark:ring-[#242429] shadow-2xs`}
                      >
                        {lead.name
                          .split(' ')
                          .map((p) => p[0])
                          .join('')
                          .slice(0, 2)}
                      </div>
                      <div
                        className="absolute -bottom-1 -right-1 flex size-3.5 items-center justify-center rounded-full bg-white dark:bg-[#161619] shadow-xs"
                        title={lead.channel}
                      >
                        <ChannelIcon className={`size-2.5 ${channelColor}`} />
                      </div>
                    </div>

                    {/* Info & Tags */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <p className="truncate text-xs font-black text-[var(--ink)] dark:text-white">
                          {lead.name}
                        </p>
                        <span className="text-[10px] font-medium text-[var(--muted)] dark:text-[#8c8c9a] shrink-0">
                          {lead.timeAgo}
                        </span>
                      </div>

                      <p className="truncate text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">
                        {lead.role} · {lead.company}
                      </p>
                    </div>
                  </div>

                  {/* Preview message */}
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-[#4f4b45] dark:text-zinc-300">
                    {lead.preview}
                  </p>

                  {/* Explee-style Conversion Label Pills */}
                  <div className="mt-2.5 flex items-center justify-between gap-1.5 pt-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {lead.threadLabel === 'Hot' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#ffe8d9] dark:bg-[#331c10] px-2 py-0.5 text-[9px] font-black text-[#c2410c] dark:text-[#fb923c] whitespace-nowrap">
                          <Flame size={10} /> Hot
                        </span>
                      ) : lead.threadLabel === 'Reply scheduled' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#f1ebff] dark:bg-[#281a42] px-2 py-0.5 text-[9px] font-black text-[#673ab7] dark:text-[#c4b5fd] whitespace-nowrap">
                          <Clock size={10} /> Reply scheduled
                        </span>
                      ) : lead.threadLabel === 'Demo Booked' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#e8f8e8] dark:bg-[#122e18] px-2 py-0.5 text-[9px] font-black text-[#2e7d32] dark:text-[#4ade80] whitespace-nowrap">
                          <Calendar size={10} /> Demo Booked
                        </span>
                      ) : lead.threadLabel === 'Out of office' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#e0f2f1] dark:bg-[#0c2a26] px-2 py-0.5 text-[9px] font-black text-[#00796b] dark:text-[#5eead4] whitespace-nowrap">
                          Out of office
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-[#f2ece2] dark:bg-[#242429] px-2 py-0.5 text-[9px] font-bold text-[var(--muted)] dark:text-[#8c8c9a] whitespace-nowrap">
                          {lead.threadLabel}
                        </span>
                      )}
                      <span className="truncate rounded-full bg-[#f4eee3] dark:bg-[#242429] px-2 py-0.5 text-[9px] font-bold text-[var(--muted)] dark:text-zinc-300">
                        {lead.listener}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => toggleStarred(lead.id, e)}
                      className={`flex size-5 items-center justify-center rounded-full transition ${
                        lead.starred
                          ? 'text-[#f5a623]'
                          : 'text-transparent group-hover:text-[var(--muted)] hover:!text-[#f5a623]'
                      }`}
                    >
                      <Star size={11} className={lead.starred ? 'fill-[#f5a623]' : ''} />
                    </button>
                  </div>
                </div>
              )
            })
          )}
        </div>
      </aside>

      {/* ============================================================ */}
      {/* COLUMN 2: CENTER THREAD (EXPANSIVE FLEX-1 FULL SCREEN)       */}
      {/* ============================================================ */}
      <section className="flex min-w-0 min-h-0 flex-1 flex-col bg-[#fffefb] dark:bg-[#0c0c0e]">
        {/* Thread Header (Rep ➔ Lead like Explee Screenshot 2) */}
        <header className="shrink-0 border-b border-[var(--border)] dark:border-[#222226] bg-white/95 dark:bg-[#111114]/90 px-6 py-3.5 backdrop-blur-md">
          <div className="flex items-center justify-between gap-4">
            {/* Left: Rep ➔ Lead */}
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex items-center -space-x-1.5 shrink-0">
                <div className="flex size-8 items-center justify-center rounded-xl bg-[var(--ink)] text-[10px] font-black text-white ring-2 ring-white dark:ring-[#222226]">
                  YB
                </div>
                <div
                  className={`flex size-8 items-center justify-center rounded-xl text-[10px] font-black ${selectedLead.tone} ring-2 ring-white dark:ring-[#222226] shadow-2xs`}
                >
                  {selectedLead.name
                    .split(' ')
                    .map((p) => p[0])
                    .join('')
                    .slice(0, 2)}
                </div>
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[var(--muted)] dark:text-[#8c8c9a]">Yusuf Bello</span>
                  <span className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">➔</span>
                  <h2 className="truncate text-sm font-black text-[var(--ink)] dark:text-white">
                    {selectedLead.name}
                  </h2>
                  <span className="text-xs font-medium text-[var(--muted)] dark:text-[#8c8c9a]">·</span>
                  <span className="truncate text-xs font-bold text-[var(--muted)] dark:text-[#8c8c9a]">
                    {selectedLead.company}
                  </span>
                  <span className="flex items-center gap-1 rounded-full bg-[#f4eee3] dark:bg-[#202026] px-2 py-0.5 text-[9px] font-extrabold text-[var(--muted)] dark:text-zinc-300 whitespace-nowrap">
                    {selectedLead.channel === 'whatsapp' ? (
                      <WhatsAppIcon className="size-2.5 text-[#25D366]" />
                    ) : (
                      <TelegramIcon className="size-2.5 text-[#229ED9]" />
                    )}
                    <span>{selectedLead.listener}</span>
                  </span>
                </div>
                <p className="truncate text-[11px] text-[var(--muted)] dark:text-[#8c8c9a]">
                  {selectedLead.role} · {selectedLead.date} ({selectedLead.timeAgo})
                </p>
              </div>
            </div>

            {/* Right: Tag dropdown, Call, Lead Info button */}
            <div className="flex items-center gap-2 shrink-0">
              {/* Conversion Label Dropdown (Hot, Demo Booked, etc.) */}
              <div className="relative" ref={threadStatusRef}>
                <button
                  type="button"
                  onClick={() => setThreadStatusDropdownOpen((o) => !o)}
                  className="flex items-center gap-1.5 rounded-full border border-[var(--border)] dark:border-[#2a2a30] bg-white dark:bg-[#161619] px-3 py-1.5 text-xs font-extrabold text-[var(--ink)] dark:text-white shadow-2xs hover:bg-[#fffcf6] dark:hover:bg-[#1c1c22]"
                >
                  {selectedLead.threadLabel === 'Hot' ? (
                    <span className="flex items-center gap-1 text-[#c2410c] dark:text-[#fb923c]">
                      <Flame size={12} /> Hot
                    </span>
                  ) : selectedLead.threadLabel === 'Demo Booked' ? (
                    <span className="flex items-center gap-1 text-[#2e7d32] dark:text-[#4ade80]">
                      <Calendar size={12} /> Demo Booked
                    </span>
                  ) : (
                    <span>{selectedLead.threadLabel}</span>
                  )}
                  <ChevronDown size={11} className="text-[var(--muted)] dark:text-[#8c8c9a]" />
                </button>

                {threadStatusDropdownOpen && (
                  <div className="absolute right-0 z-30 mt-1 w-44 overflow-hidden rounded-xl border border-[var(--border)] dark:border-[#2a2a30] bg-white dark:bg-[#161619] p-1.5 shadow-xl">
                    {(
                      [
                        'Hot',
                        'Reply scheduled',
                        'Demo Booked',
                        'Needs reply',
                        'Got reply',
                        'Out of office',
                        'Not interested',
                      ] as ThreadLabel[]
                    ).map((label) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() => changeThreadLabel(label)}
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-bold ${
                          selectedLead.threadLabel === label
                            ? 'bg-[#fff4c9] dark:bg-[#282010] text-[var(--ink)] dark:text-[#ffc93c]'
                            : 'hover:bg-[#fffaf0] dark:hover:bg-[#202026] text-[var(--ink)] dark:text-zinc-200'
                        }`}
                      >
                        <span>{label}</span>
                        {selectedLead.threadLabel === label && <span className="text-[10px]">✓</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <a
                href={`tel:${selectedLead.phone}`}
                className="hidden md:flex items-center gap-1 rounded-full border border-[var(--border)] dark:border-[#2a2a30] bg-white dark:bg-[#161619] px-3 py-1.5 text-xs font-bold text-[var(--ink)] dark:text-white shadow-2xs hover:bg-[#fffcf6] dark:hover:bg-[#1c1c22]"
              >
                <Phone size={12} className="text-[var(--muted)] dark:text-[#8c8c9a]" />
                <span>Call</span>
              </a>

              {/* Star Button */}
              <button
                type="button"
                onClick={() => toggleStarred(selectedLead.id)}
                aria-label="Star lead"
                className={`flex size-8 items-center justify-center rounded-full border transition ${
                  selectedLead.starred
                    ? 'border-[#e2b72f] bg-[#fff4c9] dark:bg-[#332608] text-[#b8860b] dark:text-[#fcd34d]'
                    : 'border-[var(--border)] dark:border-[#2a2a30] bg-white dark:bg-[#161619] text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
                }`}
              >
                <Star size={13} className={selectedLead.starred ? 'fill-[#b8860b] dark:fill-[#fcd34d]' : ''} />
              </button>

              {/* Lead Info Toggle Button */}
              <button
                type="button"
                onClick={() => setDetailsOpen((o) => !o)}
                className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-extrabold transition shadow-2xs ${
                  detailsOpen
                    ? 'border-[#e2b72f] bg-[#fff4c9] dark:bg-[#332608] text-[#7d5600] dark:text-[#fcd34d]'
                    : 'border-[var(--border)] dark:border-[#2a2a30] bg-white dark:bg-[#161619] text-[var(--ink)] dark:text-white hover:border-[#d9cfbe] dark:hover:border-[#383840]'
                }`}
              >
                {detailsOpen ? <PanelRightClose size={13} /> : <PanelRight size={13} />}
                <span>Lead Info</span>
              </button>
            </div>
          </div>
        </header>

        {/* Conversation Scroll Stream */}
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4 custom-scrollbar">
          <div className="mx-auto max-w-[840px] space-y-3.5">
            {/* Explee-style Hot Lead AI Classification Confirmation Banner */}
            {selectedLead.flaggedAsHot && (
              <div className="flex items-center justify-between rounded-xl border border-[#f5dda6] dark:border-[#523315] bg-[#fff9ea] dark:bg-[#26180a] px-4 py-2.5 text-xs shadow-2xs">
                <div className="flex items-center gap-2">
                  <Flame size={14} className="text-[#c2410c] dark:text-[#fb923c]" />
                  <span className="font-bold text-[#6e4600] dark:text-[#fed7aa]">
                    Our AI flagged this reply as a <strong>Hot Lead</strong> — is that right?
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {hotFeedbackGiven[selectedLead.id] === 'yes' ? (
                    <span className="flex items-center gap-1 text-[11px] font-black text-[#2e7d32] dark:text-[#4ade80]">
                      <Check size={13} /> Confirmed Hot Lead
                    </span>
                  ) : hotFeedbackGiven[selectedLead.id] === 'no' ? (
                    <span className="text-[11px] font-bold text-[var(--muted)] dark:text-[#8c8c9a]">Feedback noted</span>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setHotFeedbackGiven((p) => ({ ...p, [selectedLead.id]: 'yes' }))
                          changeThreadLabel('Hot')
                        }}
                        className="rounded-full bg-[#e5a01d] px-3 py-1 text-[10px] font-black text-white hover:bg-[#c98914]"
                      >
                        Yes, hot lead
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setHotFeedbackGiven((p) => ({ ...p, [selectedLead.id]: 'no' }))
                          changeThreadLabel('Needs reply')
                        }}
                        className="rounded-full border border-[#dec9ab] dark:border-[#523315] bg-white dark:bg-[#1a1410] px-2.5 py-1 text-[10px] font-bold text-[#6e4600] dark:text-[#fed7aa] hover:bg-[#fff4df] dark:hover:bg-[#2a2016]"
                      >
                        Not a hot lead
                      </button>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Explee-style Auto-Reply Scheduled Banner */}
            {selectedLead.autoReplyScheduled && selectedLead.autoReplyScheduled.scheduled && (
              <div className="flex items-center justify-between rounded-xl border border-[#d8c5f8] dark:border-[#432377] bg-[#f5f0ff] dark:bg-[#1a132c] px-4 py-2.5 text-xs shadow-2xs">
                <div className="flex items-center gap-2">
                  <Sparkles size={14} className="text-[#673ab7] dark:text-[#a78bfa]" />
                  <span className="font-bold text-[#4527a0] dark:text-[#d8b4fe]">
                    Auto-reply scheduled · Sends in{' '}
                    <strong>{selectedLead.autoReplyScheduled.sendIn}</strong>
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setComposerTab('reply')}
                    className="rounded-full border border-[#c4a9f3] dark:border-[#573099] bg-white dark:bg-[#24183d] px-3 py-1 text-[10px] font-extrabold text-[#512da8] dark:text-[#e9d5ff] hover:bg-[#ede3fe] dark:hover:bg-[#2f1f50]"
                  >
                    Edit draft
                  </button>
                  <button
                    type="button"
                    onClick={handleSendNow}
                    className="rounded-full bg-[#673ab7] px-3.5 py-1 text-[10px] font-extrabold text-white hover:bg-[#512da8]"
                  >
                    Send now
                  </button>
                </div>
              </div>
            )}

            {/* Day Divider */}
            <div className="relative my-3 flex items-center justify-center">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-[var(--border)] dark:border-[#242429]" />
              </div>
              <span className="relative rounded-full bg-[#f4eee3] dark:bg-[#1a1a20] px-3 py-0.5 text-[9px] font-extrabold tracking-wider uppercase text-[var(--muted)] dark:text-[#8c8c9a]">
                WhatsApp Conversation History
              </span>
            </div>

            {/* Messages Thread */}
            {selectedLead.messages.map((msg) => {
              if (msg.sender === 'system') {
                return (
                  <div key={msg.id} className="flex justify-center my-1.5">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f0fadf] dark:bg-[#122818] px-3 py-0.5 text-[10px] font-bold text-[#356e18] dark:text-[#86efac]">
                      <CheckCircle2 size={11} /> {msg.text} · {msg.time}
                    </span>
                  </div>
                )
              }

              if (msg.sender === 'note') {
                return (
                  <div
                    key={msg.id}
                    className="mx-auto my-2.5 max-w-[85%] rounded-xl border border-[#f5d990] dark:border-[#57401c] bg-[#fff9ea] dark:bg-[#261d0f] p-3 shadow-2xs"
                  >
                    <div className="flex items-center gap-1.5 text-[10px] font-extrabold text-[#875c0c] dark:text-[#fde047]">
                      <Lock size={11} />
                      <span>Team Note by {msg.authorName || 'Rep'}</span>
                      <span className="ml-auto text-[9px] font-medium text-[var(--muted)] dark:text-[#8c8c9a]">
                        {msg.time}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#4a3a1a] dark:text-zinc-200">{msg.text}</p>
                  </div>
                )
              }

              if (msg.sender === 'me') {
                return (
                  <div key={msg.id} className="flex flex-col items-end">
                    <div className="max-w-[76%] rounded-2xl rounded-br-[4px] bg-[#232323] dark:bg-[#27272f] p-4 text-xs leading-relaxed text-white shadow-md">
                      <p className="whitespace-pre-line">{msg.text}</p>
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 px-1 text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">
                      <span>{msg.time}</span>
                      {msg.status === 'read' ? (
                        <span className="flex items-center text-[#3b82f6]" title="Read">
                          <CheckCheck size={13} />
                        </span>
                      ) : msg.status === 'delivered' ? (
                        <span className="flex items-center text-[var(--muted)] dark:text-[#8c8c9a]" title="Delivered">
                          <CheckCheck size={13} />
                        </span>
                      ) : (
                        <span className="flex items-center text-[var(--muted)] dark:text-[#8c8c9a]" title="Sent">
                          <Check size={13} />
                        </span>
                      )}
                    </div>
                  </div>
                )
              }

              // Inbound (lead)
              return (
                <div key={msg.id} className="flex flex-col items-start">
                  <div className="flex items-start gap-2.5 max-w-[80%]">
                    <div
                      className={`mt-1 flex size-7 shrink-0 items-center justify-center rounded-xl text-[9px] font-black ${selectedLead.tone}`}
                    >
                      {selectedLead.name
                        .split(' ')
                        .map((p) => p[0])
                        .join('')
                        .slice(0, 2)}
                    </div>
                    <div>
                      <div className="rounded-2xl rounded-bl-[4px] border border-[var(--border)] dark:border-[#26262b] bg-white dark:bg-[#161619] p-4 text-xs leading-relaxed text-[var(--ink)] dark:text-zinc-200 shadow-2xs">
                        <p className="whitespace-pre-line">{msg.text}</p>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 px-1 text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">
                        <span className="font-bold text-[var(--ink)] dark:text-white">
                          {selectedLead.name.split(' ')[0]}
                        </span>
                        <span>·</span>
                        <span>{msg.time}</span>
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}

            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Composer Dock with AI Pre-Generated Draft & Thread AI Agent Review */}
        <footer className="shrink-0 border-t border-[var(--border)] dark:border-[#222226] bg-white dark:bg-[#111114] p-3.5 sm:p-4">
          <div className="mx-auto max-w-[840px]">
            {showAttachmentAlert && (
              <div className="mb-2 flex items-center justify-between rounded-xl bg-[#f0fadf] dark:bg-[#122818] px-3 py-1.5 text-xs font-bold text-[#347d28] dark:text-[#86efac]">
                <span>📎 Attached: Kilo_Business_Dispatch_Overview.pdf</span>
                <button onClick={() => setShowAttachmentAlert(false)} className="text-[10px]">
                  ✕
                </button>
              </div>
            )}

            {/* Composer Box */}
            <div className="rounded-2xl border border-[var(--border)] dark:border-[#26262b] bg-[#fffbf4] dark:bg-[#161619] p-3.5 shadow-xs">
              {/* 3 Tabs: 1) Lead Reply, 2) Review Thread AI Agent, 3) Internal Team Note */}
              <div className="flex items-center justify-between border-b border-[var(--border)] dark:border-[#242429] pb-2 px-1">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setComposerTab('reply')}
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold transition whitespace-nowrap ${
                      composerTab === 'reply'
                        ? 'bg-[#e7f9ee] dark:bg-[#0f2d1a] text-[#128c46] dark:text-[#4ade80] shadow-2xs'
                        : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
                    }`}
                  >
                    {selectedLead.channel === 'whatsapp' ? (
                      <WhatsAppIcon className="size-3 text-[#25D366]" />
                    ) : (
                      <TelegramIcon className="size-3 text-[#229ED9]" />
                    )}
                    <span>Draft Reply to {selectedLead.name.split(' ')[0]}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setComposerTab('agent-review')}
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold transition whitespace-nowrap ${
                      composerTab === 'agent-review'
                        ? 'bg-[#f1ebff] dark:bg-[#241544] text-[#5e35b1] dark:text-[#c4b5fd] shadow-2xs'
                        : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
                    }`}
                    title="Review the assigned AI employee for this lead"
                  >
                    <Bot size={13} />
                    <span>Review AI Agent</span>
                    <span className="size-1.5 rounded-full bg-[#673ab7]" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setComposerTab('note')}
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold transition whitespace-nowrap ${
                      composerTab === 'note'
                        ? 'bg-[#fff4c9] dark:bg-[#2e210a] text-[#7d5600] dark:text-[#fde047] shadow-2xs'
                        : 'text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white'
                    }`}
                  >
                    <Lock size={12} />
                    <span>Team Note</span>
                  </button>
                </div>

                <span className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a] font-medium hidden sm:inline">
                  {composerTab === 'reply'
                    ? 'Auto-drafted by AI'
                    : composerTab === 'agent-review'
                    ? 'Steer thread AI'
                    : 'Internal only'}
                </span>
              </div>

              {/* Mode 1: Lead Reply (Pre-populated by AI) */}
              {composerTab === 'reply' && (
                <div>
                  <textarea
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    rows={3}
                    placeholder={`Write a reply to ${selectedLead.name.split(' ')[0]}...`}
                    className="mt-2.5 w-full resize-none bg-transparent px-2 text-xs leading-relaxed text-[var(--ink)] dark:text-zinc-100 outline-none placeholder:text-[var(--muted)] dark:placeholder:text-[#767682]"
                  />

                  <div className="mt-2 flex items-center justify-between pt-1 border-t border-[var(--border)] dark:border-[#242429]">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAttachmentAlert(true)}
                        aria-label="Attach file"
                        className="flex size-7 items-center justify-center rounded-full text-[var(--muted)] dark:text-[#8c8c9a] hover:bg-white dark:hover:bg-[#202026] hover:text-[var(--ink)] dark:hover:text-white"
                        title="Attach pitch deck"
                      >
                        <Paperclip size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDraft(
                            (prev) =>
                              `${prev}\n\nHere is my direct booking link to schedule a 10-minute walkthrough: https://cal.com/kilobusiness/demo`
                          )
                        }}
                        className="flex items-center gap-1 rounded-full bg-[#f4eee3] dark:bg-[#242429] px-2.5 py-1 text-[10px] font-bold text-[var(--ink)] dark:text-zinc-200 hover:bg-[#ede5d6] dark:hover:bg-[#2e2e34]"
                      >
                        <Calendar size={11} /> + Insert Cal.com Link
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleSendNow}
                        disabled={!draft.trim()}
                        className={`flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-black text-white shadow-xs transition ${
                          !draft.trim()
                            ? 'opacity-40 cursor-not-allowed bg-[var(--ink)] dark:bg-[#2b2b32]'
                            : selectedLead.channel === 'whatsapp'
                            ? 'bg-[#128C7E] hover:bg-[#0c6b60]'
                            : 'bg-[#229ED9] hover:bg-[#1a83b5]'
                        }`}
                      >
                        <span>Send Now</span>
                        <Send size={11} />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Mode 2: Review Thread AI Agent (Talk to the agent like an employee you hired) */}
              {composerTab === 'agent-review' && (
                <div className="pt-2">
                  <div className="rounded-xl bg-[#fbf9ff] dark:bg-[#1b152d] border border-[#e8ddfb] dark:border-[#3f256e] p-3 text-xs">
                    <div className="flex items-center gap-1.5 text-[10px] font-black text-[#5e35b1] dark:text-[#c4b5fd]">
                      <Bot size={13} />
                      <span>Thread AI Agent Instance · Review & Instruct</span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#554374] dark:text-[#d8b4fe]">
                      You can tell this AI agent to change tactics, offer complimentary months, or adjust tone. It will revise the response draft automatically.
                    </p>

                    {/* Agent Review Logs */}
                    {selectedLead.aiAgentReviews && selectedLead.aiAgentReviews.length > 0 && (
                      <div className="mt-2 space-y-2 border-t border-[#e8ddfb] dark:border-[#3f256e] pt-2">
                        {selectedLead.aiAgentReviews.map((rev) => (
                          <div key={rev.id} className="rounded-lg bg-white dark:bg-[#241c38] p-2 shadow-2xs text-[11px]">
                            <p className="font-bold text-[var(--ink)] dark:text-zinc-100">
                              <span className="text-[var(--muted)] dark:text-[#8c8c9a]">You:</span> "{rev.instruction}"
                            </p>
                            <p className="mt-0.5 text-[#5e35b1] dark:text-[#c4b5fd] font-medium">
                              <strong>Agent:</strong> {rev.response}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-2.5 flex items-center gap-2">
                    <input
                      value={agentInstruction}
                      onChange={(e) => setAgentInstruction(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          handleTalkToAgent()
                        }
                      }}
                      placeholder="e.g. Offer 1 month free pilot and mention Lekki hub..."
                      className="flex-1 rounded-xl border border-[var(--border)] dark:border-[#3f256e] bg-white dark:bg-[#13101c] px-3 py-1.5 text-xs text-[var(--ink)] dark:text-white outline-none focus:border-[#673ab7]"
                    />
                    <button
                      type="button"
                      onClick={handleTalkToAgent}
                      disabled={!agentInstruction.trim() || isAgentThinking}
                      className="rounded-full bg-[#673ab7] px-4 py-1.5 text-xs font-black text-white hover:bg-[#512da8] disabled:opacity-40 flex items-center gap-1.5"
                    >
                      <Sparkles size={12} className={isAgentThinking ? 'animate-spin' : ''} />
                      <span>{isAgentThinking ? 'Instructing…' : 'Instruct Agent'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Mode 3: Team Internal Note */}
              {composerTab === 'note' && (
                <div className="pt-2">
                  <textarea
                    value={newNoteText}
                    onChange={(e) => setNewNoteText(e.target.value)}
                    rows={2}
                    placeholder="Add an internal note only your team can see..."
                    className="w-full resize-none bg-transparent px-2 text-xs text-[var(--ink)] dark:text-zinc-100 outline-none placeholder:text-[var(--muted)] dark:placeholder:text-[#767682]"
                  />
                  <div className="mt-1 flex justify-end pt-1 border-t border-[var(--border)] dark:border-[#242429]">
                    <button
                      type="button"
                      onClick={handleAddNote}
                      disabled={!newNoteText.trim()}
                      className="rounded-full bg-[var(--ink)] dark:bg-white dark:text-[#0c0c0e] px-4 py-1.5 text-xs font-black text-white disabled:opacity-40 hover:bg-black dark:hover:bg-zinc-200"
                    >
                      Save Internal Note
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </footer>
      </section>

      {/* ============================================================ */}
      {/* COLUMN 3: RIGHT SIDEBAR: LEAD DATA (Explee Screenshot 2)      */}
      {/* ============================================================ */}
      {detailsOpen && (
        <aside className="relative flex w-[320px] shrink-0 flex-col border-l border-[var(--border)] dark:border-[#222226] bg-[#fffcf7] dark:bg-[#111114] 2xl:w-[340px]">
          {/* Header */}
          <div className="flex shrink-0 items-center justify-between border-b border-[var(--border)] dark:border-[#222226] px-4 py-3.5">
            <div className="flex items-center gap-2">
              <ShieldCheck size={15} className="text-[#3e8a1d] dark:text-[#4ade80]" />
              <h3 className="status-label text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">Lead Data</h3>
            </div>
            <button
              type="button"
              onClick={() => setDetailsOpen(false)}
              aria-label="Close lead data"
              className="flex size-6 items-center justify-center rounded-full text-[var(--muted)] dark:text-[#8c8c9a] hover:bg-[#f2ece1] dark:hover:bg-[#202026] hover:text-[var(--ink)] dark:hover:text-white"
            >
              <X size={14} />
            </button>
          </div>

          {/* Scrollable Content */}
          <div className="min-h-0 flex-1 overflow-y-auto p-4 custom-scrollbar space-y-4">
            {/* Profile Card */}
            <div className="rounded-2xl border border-[var(--border)] dark:border-[#26262b] bg-white dark:bg-[#161619] p-4 shadow-2xs">
              <div className="flex items-start gap-3">
                <div
                  className={`flex size-11 shrink-0 items-center justify-center rounded-xl text-xs font-black ${selectedLead.tone} ring-2 ring-[#fff4df] dark:ring-[#26262b]`}
                >
                  {selectedLead.name
                    .split(' ')
                    .map((p) => p[0])
                    .join('')
                    .slice(0, 2)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-black text-[var(--ink)] dark:text-white">
                    {selectedLead.name}
                  </p>
                  <p className="truncate text-xs text-[var(--muted)] dark:text-[#8c8c9a]">{selectedLead.role}</p>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] font-bold text-[var(--ink)] dark:text-zinc-200 truncate">
                    <Building2 size={12} className="text-[var(--muted)] dark:text-[#8c8c9a] shrink-0" />
                    {selectedLead.company}
                  </p>
                </div>
              </div>

              <p className="mt-3 text-xs text-[#524c43] dark:text-zinc-400 leading-relaxed">
                {selectedLead.bio}
              </p>

              {/* Direct Contact Bar */}
              <div className="mt-3.5 flex items-center justify-between rounded-xl bg-[#f8f4ec] dark:bg-[#1c1c22] p-2.5 text-xs">
                <div className="min-w-0">
                  <span className="block text-[9px] font-bold uppercase tracking-wider text-[var(--muted)] dark:text-[#767682]">
                    Direct Contact
                  </span>
                  <span className="block truncate font-mono text-[11px] font-bold text-[var(--ink)] dark:text-white">
                    {selectedLead.phone}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleCopyPhone}
                  className="flex size-7 items-center justify-center rounded-lg bg-white dark:bg-[#25252c] text-[var(--muted)] dark:text-[#8c8c9a] shadow-2xs hover:text-[var(--ink)] dark:hover:text-white"
                  title="Copy phone"
                >
                  {copiedPhone ? <Check size={12} className="text-[#356e18] dark:text-[#4ade80]" /> : <Copy size={12} />}
                </button>
              </div>

              <div className="mt-2.5">
                <a
                  href={`https://wa.me/${selectedLead.phone.replace(/[^0-9]/g, '')}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex w-full items-center justify-center gap-1.5 rounded-full border border-[#cbe6d2] dark:border-[#1e4d2e] bg-[#f0fbf3] dark:bg-[#0f2c1a] py-2 text-xs font-extrabold text-[#128c46] dark:text-[#4ade80] hover:bg-[#e4f7ea] dark:hover:bg-[#163d24]"
                >
                  <WhatsAppIcon className="size-3" />
                  <span>Open in WhatsApp</span>
                </a>
              </div>
            </div>

            {/* WHY THIS LEAD FITS (Explee-style purple/green badge card) */}
            <div className="rounded-2xl border border-[#d8c5f8] dark:border-[#432377] bg-[#faf7ff] dark:bg-[#1a132c] p-4 shadow-2xs">
              <div className="flex items-center gap-1.5">
                <Sparkles size={13} className="text-[#673ab7] dark:text-[#a78bfa]" />
                <p className="status-label text-[10px] text-[#5e35b1] dark:text-[#c4b5fd]">Why this lead fits</p>
              </div>

              <p className="mt-2 text-xs font-bold leading-relaxed text-[#2f1952] dark:text-white">
                {selectedLead.company} matches the ICP's courier fleet criteria.
              </p>

              <p className="mt-1 text-[11px] leading-relaxed text-[#594b6f] dark:text-[#d8b4fe]">
                {selectedLead.signalContext}
              </p>

              <div className="mt-3 flex flex-wrap gap-1.5">
                {selectedLead.reasons.map((r, i) => (
                  <span
                    key={i}
                    className="rounded-full bg-white dark:bg-[#281b45] px-2.5 py-0.5 text-[9px] font-bold text-[#5e35b1] dark:text-[#d8b4fe] border border-[#e1d5f8] dark:border-[#4a2e7c]"
                  >
                    ✓ {r}
                  </span>
                ))}
              </div>
            </div>

            {/* NOTES (Explee screenshot 2 inspired) */}
            <div className="rounded-2xl border border-[var(--border)] dark:border-[#26262b] bg-white dark:bg-[#161619] p-4 shadow-2xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <FileText size={13} className="text-[var(--muted)] dark:text-[#8c8c9a]" />
                  <p className="status-label text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">Notes</p>
                </div>
                <span className="rounded-full bg-[#f4eee3] dark:bg-[#242429] px-2 py-0.2 text-[9px] font-bold text-[var(--ink)] dark:text-zinc-300">
                  {selectedLead.notes.length}
                </span>
              </div>

              <div className="mt-2.5">
                <textarea
                  value={newNoteText}
                  onChange={(e) => setNewNoteText(e.target.value)}
                  placeholder="Add a note for your team..."
                  rows={2}
                  className="w-full resize-none rounded-xl border border-[var(--border)] dark:border-[#2a2a32] bg-[#fffdfa] dark:bg-[#131316] p-2 text-xs text-[var(--ink)] dark:text-zinc-100 outline-none placeholder:text-[var(--muted)] dark:placeholder:text-[#767682] focus:border-[#f5a623]"
                />
                <div className="mt-1.5 flex justify-end">
                  <button
                    type="button"
                    onClick={handleAddNote}
                    disabled={!newNoteText.trim()}
                    className="rounded-full bg-[var(--ink)] dark:bg-white dark:text-[#0c0c0e] px-3 py-1 text-[10px] font-black text-white disabled:opacity-40 hover:bg-black dark:hover:bg-zinc-200"
                  >
                    Save note
                  </button>
                </div>
              </div>

              {selectedLead.notes.length > 0 && (
                <div className="mt-3 space-y-2 border-t border-[var(--border)] dark:border-[#242429] pt-2.5">
                  {selectedLead.notes.map((note) => (
                    <div key={note.id} className="rounded-xl bg-[#fff9ea] dark:bg-[#241c0e] dark:border dark:border-[#4a3915] p-2.5 text-xs">
                      <div className="flex items-center justify-between text-[10px] font-bold text-[#805b00] dark:text-[#fde047]">
                        <span>{note.author}</span>
                        <span className="text-[var(--muted)] dark:text-[#8c8c9a] font-normal">{note.time}</span>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-[#4a3b1d] dark:text-zinc-200">{note.text}</p>
                    </div>
                  ))}
                </div>
              )}

              <p className="mt-3 text-[10px] text-[var(--muted)] dark:text-[#8c8c9a] text-center">
                From listener: <strong>{selectedLead.listener}</strong> · {selectedLead.date}
              </p>
            </div>
          </div>
        </aside>
      )}
    </div>
  )
}

export default function InboxPage() {
  return (
    <Shell>
      <Suspense fallback={<div className="flex h-full w-full items-center justify-center p-8 text-xs text-[var(--muted)]">Loading inbox...</div>}>
        <InboxContent />
      </Suspense>
    </Shell>
  )
}
