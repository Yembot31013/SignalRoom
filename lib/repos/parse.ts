import type { z } from 'zod'
import { AppError } from '@/lib/errors'

export function parseStored<T>(schema: z.ZodType<T>, value: unknown, label: string): T {
  const parsed = schema.safeParse(value)
  if (!parsed.success) {
    throw new AppError('internal', `Corrupt ${label} record`, {
      details: { issues: parsed.error.issues.map((issue) => issue.message) },
    })
  }
  return parsed.data
}
