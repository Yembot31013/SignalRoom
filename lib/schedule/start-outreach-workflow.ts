import { start } from 'workflow/api'
import { getScheduledSend, saveScheduledSend } from '@/lib/repos/send-repo'
import { outreachLeadWorkflow } from '@/workflows/outreach-lead'
import type { ScheduledSend } from '@/lib/schemas'

/**
 * Start the durable outreach workflow for an approved first DM.
 * Attaches workflowRunId on the ScheduledSend when available.
 */
export async function startOutreachWorkflow(input: {
  leadId: string
  firstSendId: string
}): Promise<{ runId?: string; send: ScheduledSend | null }> {
  const send = await getScheduledSend(input.firstSendId)
  if (!send) return { send: null }

  const run = await start(outreachLeadWorkflow, [
    { leadId: input.leadId, firstSendId: input.firstSendId },
  ])
  const runId =
    run && typeof run === 'object' && 'runId' in run ? String((run as { runId: string }).runId) : undefined

  const next = runId
    ? await saveScheduledSend({ ...send, workflowRunId: runId })
    : send

  return { runId, send: next }
}
