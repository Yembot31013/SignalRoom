'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Loader2 } from 'lucide-react'
import { Shell } from '@/components/signalroom/shell'
import { WorkspaceDocsEditor } from '@/components/docs/workspace-docs-editor'
import { projectDocsSchema, type ProjectDocs } from '@/lib/schemas'

export default function ProjectDocsPage() {
  const [docs, setDocs] = useState<ProjectDocs | null>(null)
  const [workspaceId, setWorkspaceId] = useState<string | null>(null)
  const [defaultModelId, setDefaultModelId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    void (async () => {
      const response = await fetch('/api/workspace')
      const payload: unknown = await response.json()
      if (typeof payload !== 'object' || payload === null || !('data' in payload)) {
        setMissing(true)
        setLoading(false)
        return
      }
      const data = payload.data
      if (typeof data !== 'object' || data === null || !('workspace' in data) || data.workspace === null) {
        setMissing(true)
        setLoading(false)
        return
      }
      if (typeof data.workspace !== 'object' || !('docs' in data.workspace)) {
        setMissing(true)
        setLoading(false)
        return
      }
      const workspace = data.workspace
      const parsed = projectDocsSchema.safeParse(workspace.docs)
      if (!parsed.success) {
        setMissing(true)
        setLoading(false)
        return
      }
      const id =
        'id' in workspace && typeof workspace.id === 'string' ? workspace.id : null
      if (!id) {
        setMissing(true)
        setLoading(false)
        return
      }
      setWorkspaceId(id)
      setDocs(parsed.data)
      setDefaultModelId(
        'defaultModelId' in workspace && typeof workspace.defaultModelId === 'string'
          ? workspace.defaultModelId
          : null,
      )
      setLoading(false)
    })()
  }, [])

  return (
    <Shell>
      <div className="flex h-full w-full flex-1 flex-col overflow-y-auto p-6 lg:p-10 custom-scrollbar">
        {loading ? (
          <div className="flex flex-1 items-center justify-center text-[var(--muted)]">
            <Loader2 className="animate-spin" />
          </div>
        ) : missing || !docs || !workspaceId ? (
          <div className="mx-auto max-w-md py-24 text-center">
            <h1 className="text-xl font-black">No product brief yet</h1>
            <p className="mt-2 text-sm text-[var(--muted)]">
              Paste a website URL and we’ll crawl it into a new-hire brief.
            </p>
            <Link
              href="/onboarding"
              className="mt-6 inline-flex rounded-full bg-[var(--ink)] px-5 py-2 text-xs font-bold text-white dark:bg-white dark:text-[#111114]"
            >
              Generate workspace
            </Link>
          </div>
        ) : (
          <WorkspaceDocsEditor
            initial={docs}
            workspaceId={workspaceId}
            defaultModelId={defaultModelId}
          />
        )}
      </div>
    </Shell>
  )
}
