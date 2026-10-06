import { z } from 'zod'

export const channelSchema = z.enum(['whatsapp', 'telegram'])
export type Channel = z.infer<typeof channelSchema>

export const isoDateSchema = z.string().refine((value) => !Number.isNaN(Date.parse(value)), {
  message: 'Invalid ISO timestamp',
})

export const slugSchema = z
  .string()
  .min(2)
  .max(80)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)

export function nowIso(): string {
  return new Date().toISOString()
}

export function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
  return slug.length >= 2 ? slug : `item-${Date.now().toString(36)}`
}
