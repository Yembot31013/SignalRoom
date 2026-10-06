import { z } from 'zod'

export const onboardingEventSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('queued'), message: z.string() }),
  z.object({
    kind: z.literal('thinking'),
    message: z.string(),
    gaps: z.array(z.string()).default([]),
    lookingFor: z.string().optional(),
  }),
  z.object({
    kind: z.literal('fetching'),
    url: z.string(),
    message: z.string(),
    pagesRead: z.number().int().nonnegative(),
  }),
  z.object({
    kind: z.literal('page'),
    url: z.string(),
    title: z.string(),
    snippet: z.string(),
    jsShell: z.boolean(),
    message: z.string(),
  }),
  z.object({ kind: z.literal('skipped'), url: z.string(), message: z.string() }),
  z.object({
    kind: z.literal('search'),
    query: z.string(),
    hits: z.number().int().nonnegative(),
    message: z.string(),
  }),
  z.object({ kind: z.literal('extracting'), message: z.string() }),
  z.object({ kind: z.literal('enriching'), message: z.string() }),
  z.object({
    kind: z.literal('insight'),
    label: z.string(),
    value: z.string(),
    message: z.string().optional(),
  }),
  z.object({ kind: z.literal('workspace'), workspaceId: z.string(), slug: z.string(), message: z.string() }),
  z.object({ kind: z.literal('done'), message: z.string() }),
  z.object({ kind: z.literal('error'), message: z.string() }),
])

export type OnboardingEvent = z.infer<typeof onboardingEventSchema>
