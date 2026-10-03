'use client'

import React, { useState } from 'react'
import {
  Building2,
  Calendar,
  Check,
  Copy,
  ExternalLink,
  FileCode2,
  FileText,
  Globe,
  MapPin,
  Pencil,
  Plus,
  Save,
  Sparkles,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react'
import { Shell } from '@/components/signalroom/shell'
import { defaultProjectDocs, type ProjectDocsData } from '@/components/signalroom/data'

export default function ProjectDocsPage() {
  const [docsData, setDocsData] = useState<ProjectDocsData>(defaultProjectDocs)
  const [editingCompany, setEditingCompany] = useState(false)
  const [newCompetitor, setNewCompetitor] = useState('')
  const [showAddCompetitor, setShowAddCompetitor] = useState(false)

  // Editing reply facts
  const [pricingText, setPricingText] = useState(docsData.replyFacts.pricing)
  const [capabilitiesText, setCapabilitiesText] = useState(docsData.replyFacts.capabilities)
  const [proofText, setProofText] = useState(docsData.replyFacts.proof)
  const [calendarLink, setCalendarLink] = useState(docsData.replyFacts.calendarLink)
  const [savedSuccess, setSavedSuccess] = useState(false)

  // Document upload modal
  const [uploadModalOpen, setUploadModalOpen] = useState(false)
  const [newDocTitle, setNewDocTitle] = useState('')
  const [newDocSummary, setNewDocSummary] = useState('')
  const [newDocTag, setNewDocTag] = useState('')

  const handleSaveFacts = () => {
    setDocsData((prev) => ({
      ...prev,
      replyFacts: {
        pricing: pricingText,
        capabilities: capabilitiesText,
        proof: proofText,
        calendarLink: calendarLink,
      },
    }))
    setSavedSuccess(true)
    setTimeout(() => setSavedSuccess(false), 2500)
  }

  const handleAddCompetitor = () => {
    if (!newCompetitor.trim()) return
    setDocsData((prev) => ({
      ...prev,
      company: {
        ...prev.company,
        competitors: [...prev.company.competitors, newCompetitor.trim()],
      },
    }))
    setNewCompetitor('')
    setShowAddCompetitor(false)
  }

  const handleRemoveCompetitor = (name: string) => {
    setDocsData((prev) => ({
      ...prev,
      company: {
        ...prev.company,
        competitors: prev.company.competitors.filter((c) => c !== name),
      },
    }))
  }

  const handleAddDocument = () => {
    if (!newDocTitle.trim() || !newDocSummary.trim()) return

    const newDoc = {
      id: `doc-${Date.now()}`,
      title: newDocTitle.trim(),
      summary: newDocSummary.trim(),
      tags: newDocTag ? [newDocTag.trim()] : ['Custom'],
      lastUpdated: 'Today',
    }

    setDocsData((prev) => ({
      ...prev,
      documents: [newDoc, ...prev.documents],
    }))

    setNewDocTitle('')
    setNewDocSummary('')
    setNewDocTag('')
    setUploadModalOpen(false)
  }

  const handleDeleteDocument = (id: string) => {
    setDocsData((prev) => ({
      ...prev,
      documents: prev.documents.filter((d) => d.id !== id),
    }))
  }

  return (
    <Shell>
      <div className="flex h-full w-full min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-[#fffdf8] dark:bg-[#0c0c0e] p-6 lg:p-10 custom-scrollbar text-[var(--ink)] dark:text-[#f4f4f6]">
        <div className="mx-auto w-full max-w-[960px] space-y-8">
          {/* Header */}
          <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] dark:border-[#222226] pb-6">
            <div>
              <p className="status-label text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">Setup / Knowledge Hub</p>
              <h1 className="mt-1 text-2xl font-black tracking-tight text-[var(--ink)] dark:text-white">
                Project docs
              </h1>
              <p className="mt-1 text-xs text-[var(--muted)] dark:text-[#8c8c9a]">
                Everything the AI agent knows about your company: profile, competitors, and facts it uses in outbound outreach and replies.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSaveFacts}
                className="flex items-center gap-1.5 rounded-full bg-[var(--ink)] dark:bg-white px-4 py-2 text-xs font-black text-white dark:text-[#111114] shadow-xs hover:bg-black dark:hover:bg-zinc-200 transition"
              >
                {savedSuccess ? <Check size={13} className="text-[var(--yellow)] dark:text-emerald-600" /> : <Save size={13} />}
                <span>{savedSuccess ? 'Saved' : 'Save Changes'}</span>
              </button>
            </div>
          </div>

          {/* Section 1: Company Profile */}
          <section className="space-y-3">
            <div>
              <h2 className="text-sm font-black text-[var(--ink)] dark:text-white">Company</h2>
              <p className="text-xs text-[var(--muted)] dark:text-[#8c8c9a]">
                The core profile every listener, email, and chat reply builds upon.
              </p>
            </div>

            <div className="rounded-2xl border border-[var(--border)] dark:border-[#242429] bg-white dark:bg-[#161619] p-6 shadow-2xs">
              <div className="flex items-start gap-4">
                <div className="flex size-13 shrink-0 items-center justify-center rounded-xl bg-[var(--ink)] dark:bg-[#ffc93c] text-white dark:text-[#111114] text-base font-black shadow-xs">
                  KB
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-base font-black text-[var(--ink)] dark:text-white">
                        {docsData.company.name}
                      </h3>
                      <p className="text-xs font-semibold text-[var(--muted)] dark:text-[#8c8c9a] flex items-center gap-1.5 mt-0.5">
                        <Globe size={11} /> {docsData.company.website}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#f4eee3] dark:bg-[#202026] px-2.5 py-0.5 text-[10px] font-bold text-[var(--muted)] dark:text-zinc-300">
                        <MapPin size={10} /> {docsData.company.location}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#f0fadf] dark:bg-emerald-950/80 px-2.5 py-0.5 text-[10px] font-bold text-[#356e18] dark:text-emerald-400 border border-transparent dark:border-emerald-800/40">
                        {docsData.company.industry}
                      </span>
                    </div>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-[#4a453e] dark:text-zinc-300">
                    {docsData.company.description}
                  </p>

                  {/* Competitors Tags */}
                  <div className="mt-4 border-t border-[var(--border)] dark:border-[#242429] pt-3.5">
                    <p className="status-label text-[9px] text-[var(--muted)] dark:text-[#767682] mb-2">
                      Known Competitors (AI steers leads away from these)
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {docsData.company.competitors.map((comp) => (
                        <span
                          key={comp}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] dark:border-[#2a2a32] bg-[#f8f4ec] dark:bg-[#202026] px-3 py-1 text-xs font-bold text-[var(--ink)] dark:text-zinc-200"
                        >
                          <span>{comp}</span>
                          <button
                            type="button"
                            onClick={() => handleRemoveCompetitor(comp)}
                            className="text-[var(--muted)] dark:text-[#8c8c9a] hover:text-red-600 dark:hover:text-red-400"
                          >
                            <X size={10} />
                          </button>
                        </span>
                      ))}

                      {showAddCompetitor ? (
                        <div className="flex items-center gap-1">
                          <input
                            value={newCompetitor}
                            onChange={(e) => setNewCompetitor(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleAddCompetitor()
                            }}
                            placeholder="competitor.com"
                            className="rounded-full border border-[var(--border)] dark:border-[#2a2a32] bg-white dark:bg-[#1a1a20] px-2.5 py-1 text-xs text-[var(--ink)] dark:text-white outline-none"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={handleAddCompetitor}
                            className="rounded-full bg-[var(--ink)] dark:bg-white px-2.5 py-1 text-[10px] font-bold text-white dark:text-[#111114]"
                          >
                            Add
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowAddCompetitor(false)}
                            className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setShowAddCompetitor(true)}
                          className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#d8cfbe] dark:border-[#383842] px-3 py-1 text-xs font-bold text-[var(--muted)] dark:text-[#8c8c9a] hover:border-[var(--ink)] dark:hover:border-white hover:text-[var(--ink)] dark:hover:text-white"
                        >
                          <Plus size={11} />
                          <span>Add competitor</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Section 2: Reply Facts & Calendar Link (Explee-inspired) */}
          <section className="space-y-3">
            <div>
              <h2 className="text-sm font-black text-[var(--ink)] dark:text-white">Reply facts</h2>
              <p className="text-xs text-[var(--muted)] dark:text-[#8c8c9a]">
                Facts auto-replies and listener AI lean on to answer leads: pricing, capabilities, proof, and your booking link.
              </p>
            </div>

            <div className="rounded-xl border border-[var(--border)] dark:border-[#242429] bg-white dark:bg-[#161619] p-6 shadow-2xs space-y-4">
              {/* Calendar Link */}
              <div className="rounded-xl border border-[#f5dda6] dark:border-[#423419] bg-[#fffbf2] dark:bg-[#1b1710] p-5 sm:p-6 shadow-2xs">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1 pb-3">
                  <div className="flex items-center gap-2">
                    <div className="flex size-7 items-center justify-center rounded-lg bg-[#ffeec2] dark:bg-[#33240d] text-[#875c0c] dark:text-[#fbbd23]">
                      <Calendar size={14} />
                    </div>
                    <label className="text-xs font-black text-[#5c3c04] dark:text-[#fcd34d]">
                      Demo Calendar Link (Cal.com / Calendly)
                    </label>
                  </div>
                  <span className="text-[10px] font-bold text-[#875c0c] dark:text-[#fcd34d]/80">
                    Automatically inserted into qualified follow-ups
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    value={calendarLink}
                    onChange={(e) => setCalendarLink(e.target.value)}
                    placeholder="https://cal.com/your-team/demo"
                    className="flex-1 rounded-lg border border-[#ecd291] dark:border-[#423419] bg-white dark:bg-[#141416] px-3.5 py-2.5 font-mono text-xs text-[var(--ink)] dark:text-white outline-none focus:border-[#d49918] focus:ring-1 focus:ring-[#d49918]"
                  />
                  <a
                    href={calendarLink}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1.5 rounded-lg border border-[#ecd291] dark:border-[#423419] bg-white dark:bg-[#1e1a12] px-4 py-2.5 text-xs font-bold text-[#6e4600] dark:text-[#fcd34d] hover:bg-[#fff3d4] dark:hover:bg-[#2a2417] shadow-2xs transition"
                  >
                    <ExternalLink size={12} /> Test Link
                  </a>
                </div>
              </div>

              {/* Pricing Fact */}
              <div className="rounded-xl border border-[#eee7dc] dark:border-[#26262c] bg-[#fffdf9] dark:bg-[#1a1a1f] p-4.5 sm:p-5">
                <div className="flex items-center justify-between pb-2">
                  <span className="text-xs font-black text-[var(--ink)] dark:text-white">Pricing & Tiers</span>
                  <span className="status-label text-[9px] text-[var(--muted)] dark:text-[#767682]">Auto-reply rule</span>
                </div>
                <textarea
                  value={pricingText}
                  onChange={(e) => setPricingText(e.target.value)}
                  rows={2}
                  className="w-full rounded-lg border border-[#e2d8c8] dark:border-[#2a2a32] bg-white dark:bg-[#141416] p-3 text-xs leading-relaxed text-[var(--ink)] dark:text-zinc-200 outline-none focus:border-[#f5a623]"
                />
              </div>

              {/* Capabilities & Integrations */}
              <div className="rounded-xl border border-[#eee7dc] dark:border-[#26262c] bg-[#fffdf9] dark:bg-[#1a1a1f] p-4.5 sm:p-5">
                <div className="flex items-center justify-between pb-2">
                  <span className="text-xs font-black text-[var(--ink)] dark:text-white">
                    Capabilities & Integrations
                  </span>
                  <span className="status-label text-[9px] text-[var(--muted)] dark:text-[#767682]">Auto-reply rule</span>
                </div>
                <textarea
                  value={capabilitiesText}
                  onChange={(e) => setCapabilitiesText(e.target.value)}
                  rows={2}
                  className="w-full rounded-lg border border-[#e2d8c8] dark:border-[#2a2a32] bg-white dark:bg-[#141416] p-3 text-xs leading-relaxed text-[var(--ink)] dark:text-zinc-200 outline-none focus:border-[#f5a623]"
                />
              </div>

              {/* Proof & Case Studies */}
              <div className="rounded-xl border border-[#eee7dc] dark:border-[#26262c] bg-[#fffdf9] dark:bg-[#1a1a1f] p-4.5 sm:p-5">
                <div className="flex items-center justify-between pb-2">
                  <span className="text-xs font-black text-[var(--ink)] dark:text-white">Proof & Metrics</span>
                  <span className="status-label text-[9px] text-[var(--muted)] dark:text-[#767682]">Auto-reply rule</span>
                </div>
                <textarea
                  value={proofText}
                  onChange={(e) => setProofText(e.target.value)}
                  rows={2}
                  className="w-full rounded-lg border border-[#e2d8c8] dark:border-[#2a2a32] bg-white dark:bg-[#141416] p-3 text-xs leading-relaxed text-[var(--ink)] dark:text-zinc-200 outline-none focus:border-[#f5a623]"
                />
              </div>
            </div>
          </section>

          {/* Section 3: Your Documents & Knowledge Uploads */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-black text-[var(--ink)] dark:text-white">Your documents</h2>
                <p className="text-xs text-[var(--muted)] dark:text-[#8c8c9a]">
                  Knowledge files, objection playbooks, and pitch decks your AI uses to personalize outreach.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUploadModalOpen(true)}
                className="flex items-center gap-1.5 rounded-full border border-[var(--border)] dark:border-[#2a2a32] bg-white dark:bg-[#161619] px-3.5 py-1.5 text-xs font-bold text-[var(--ink)] dark:text-white shadow-2xs hover:bg-[#fff9eb] dark:hover:bg-[#202026] transition"
              >
                <Plus size={12} />
                <span>Add document</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {docsData.documents.map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-start justify-between gap-4 rounded-xl border border-[var(--border)] dark:border-[#242429] bg-white dark:bg-[#161619] p-4.5 shadow-2xs hover:border-[#d9cfbe] dark:hover:border-[#383842] transition"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-[#f4eee3] dark:bg-[#222228] text-[var(--ink)] dark:text-white">
                      <FileText size={16} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h4 className="truncate text-xs font-black text-[var(--ink)] dark:text-white">{doc.title}</h4>
                        <span className="text-[10px] text-[var(--muted)] dark:text-[#8c8c9a]">· {doc.lastUpdated}</span>
                      </div>
                      <p className="mt-1 text-xs text-[#524c43] dark:text-zinc-300 leading-relaxed">{doc.summary}</p>
                      <div className="mt-2.5 flex items-center gap-1.5">
                        {doc.tags.map((t) => (
                          <span
                            key={t}
                            className="rounded-full bg-[#f4eee3] dark:bg-[#222228] px-2.5 py-0.5 text-[9px] font-bold text-[var(--muted)] dark:text-zinc-300"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDeleteDocument(doc.id)}
                    className="flex size-7 items-center justify-center rounded-lg text-[var(--muted)] dark:text-[#8c8c9a] hover:bg-[#faeae7] dark:hover:bg-red-950/40 hover:text-red-600 dark:hover:text-red-400 transition shrink-0"
                    title="Delete document"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Modal: Add Document */}
      {uploadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 dark:bg-black/70 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl border border-[var(--border)] dark:border-[#2a2a30] bg-[#fffcf6] dark:bg-[#161619] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-[var(--ink)] dark:text-white">Add Knowledge Document</h3>
                <p className="text-xs text-[var(--muted)] dark:text-[#8c8c9a] mt-0.5">
                  Paste guidelines, FAQ sheets, or objections for the AI agent to follow.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                className="flex size-8 items-center justify-center rounded-full hover:bg-[#ede5d6] dark:hover:bg-[#22222a] text-[var(--muted)] dark:text-white"
              >
                <X size={15} />
              </button>
            </div>

            <div className="mt-4 space-y-3.5">
              <div>
                <label className="status-label block text-[10px] text-[var(--muted)] dark:text-[#767682] mb-1">
                  Document Title
                </label>
                <input
                  value={newDocTitle}
                  onChange={(e) => setNewDocTitle(e.target.value)}
                  placeholder="e.g. Free 1-Month Trial Rules & Objections"
                  className="w-full rounded-xl border border-[var(--border)] dark:border-[#2a2a30] bg-white dark:bg-[#1a1a20] p-2.5 text-xs text-[var(--ink)] dark:text-white outline-none focus:border-[#f5a623]"
                />
              </div>

              <div>
                <label className="status-label block text-[10px] text-[var(--muted)] dark:text-[#767682] mb-1">Tag</label>
                <input
                  value={newDocTag}
                  onChange={(e) => setNewDocTag(e.target.value)}
                  placeholder="e.g. Objections, Pricing, Pitch"
                  className="w-full rounded-xl border border-[var(--border)] dark:border-[#2a2a30] bg-white dark:bg-[#1a1a20] p-2.5 text-xs text-[var(--ink)] dark:text-white outline-none focus:border-[#f5a623]"
                />
              </div>

              <div>
                <label className="status-label block text-[10px] text-[var(--muted)] dark:text-[#767682] mb-1">
                  Content / Summary
                </label>
                <textarea
                  value={newDocSummary}
                  onChange={(e) => setNewDocSummary(e.target.value)}
                  placeholder="Paste the core instructions or facts that the AI agent must memorize..."
                  rows={4}
                  className="w-full resize-none rounded-xl border border-[var(--border)] dark:border-[#2a2a30] bg-white dark:bg-[#1a1a20] p-2.5 text-xs text-[var(--ink)] dark:text-white outline-none focus:border-[#f5a623]"
                />
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                className="rounded-full px-4 py-2 text-xs font-bold text-[var(--muted)] dark:text-[#8c8c9a] hover:text-[var(--ink)] dark:hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAddDocument}
                disabled={!newDocTitle.trim() || !newDocSummary.trim()}
                className="rounded-full bg-[var(--ink)] dark:bg-white px-5 py-2 text-xs font-extrabold text-white dark:text-[#111114] transition hover:bg-black dark:hover:bg-zinc-200 disabled:opacity-40"
              >
                Add Knowledge
              </button>
            </div>
          </div>
        </div>
      )}
    </Shell>
  )
}
