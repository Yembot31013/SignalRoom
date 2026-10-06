import type { ZodType } from 'zod'

export type ToolUiCopy = {
  label: string
  summary: (input: unknown, output: unknown) => string
}

export type AgentToolDefinition<I, O> = {
  name: string
  label: string
  description: string
  inputSchema: ZodType<I>
  outputSchema: ZodType<O>
  execute: (input: I) => Promise<O>
  ui: ToolUiCopy
}

export function defineTool<I, O>(definition: AgentToolDefinition<I, O>): AgentToolDefinition<I, O> {
  return definition
}
