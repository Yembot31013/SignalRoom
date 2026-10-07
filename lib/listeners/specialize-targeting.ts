import { generateText, Output } from 'ai'
import { hasAnyAiKey, pickConfiguredModelId, resolveLanguageModel } from '@/lib/ai/provider'
import { projectBrief } from '@/lib/docs/brief'
import {
  applySpecializationToScope,
  clampSpecializationToProject,
  purposeOnlySpecialization,
  specializedTargetingSchema,
  type SpecializedTargeting,
} from '@/lib/listeners/targeting-specialize'
import type { ProjectDocs, TargetingScope } from '@/lib/schemas'

const SPECIALIZE_INSTRUCTIONS = [
  'You specialize a SignalRoom listener ICP inside an existing project brief.',
  'The workspace docs are the source of truth for the whole product.',
  'The listener purpose only narrows who this listener watches for (e.g. fleet operators vs riders).',
  'Never invent geographies, buyers, or exclusions that contradict the project.',
  'Prefer subsets of project lists. If unsure, keep the project value.',
  'negativeExclusions must keep project exclusions and may add purpose-specific people to ignore.',
  'Every array item must be a short chip phrase (under 12 words). Never paste paragraphs into arrays.',
  'offer and customerProblem: at most 2 short sentences each, or reuse the project wording.',
  'exampleClients: real company names from the brief only; leave empty if none are known.',
  'positiveCriteria: concrete qualification chips, not a restatement of the whole purpose essay.',
].join(' ')

export async function specializeListenerTargeting(input: {
  docs: ProjectDocs
  projectScope: TargetingScope
  purpose: string
  groupName?: string
}): Promise<SpecializedTargeting> {
  const purpose = input.purpose.trim()
  const fallback = purposeOnlySpecialization(input.projectScope, purpose)
  if (!purpose || !hasAnyAiKey()) {
    return clampSpecializationToProject(input.projectScope, fallback)
  }
  const modelId = pickConfiguredModelId()
  if (!modelId) {
    return clampSpecializationToProject(input.projectScope, fallback)
  }
  try {
    const { output } = await generateText({
      model: resolveLanguageModel(modelId),
      instructions: SPECIALIZE_INSTRUCTIONS,
      prompt: [
        `Listener purpose: ${purpose}`,
        input.groupName ? `Group: ${input.groupName}` : '',
        '',
        'Project brief:',
        projectBrief(input.docs),
        '',
        'Project targeting snapshot:',
        JSON.stringify(
          {
            offer: input.projectScope.offer,
            customerProblem: input.projectScope.customerProblem,
            geography: input.projectScope.geography.selected,
            companySize: input.projectScope.companySize.selected,
            decisionMakers: input.projectScope.decisionMakers.selected,
            painTriggers: input.projectScope.painTriggers.selected,
            negativeExclusions: input.projectScope.negativeExclusions.selected,
          },
          null,
          2,
        ),
      ]
        .filter(Boolean)
        .join('\n'),
      output: Output.object({ schema: specializedTargetingSchema }),
    })
    if (!output) return clampSpecializationToProject(input.projectScope, fallback)
    return clampSpecializationToProject(input.projectScope, output)
  } catch {
    return clampSpecializationToProject(input.projectScope, fallback)
  }
}

export { applySpecializationToScope }
