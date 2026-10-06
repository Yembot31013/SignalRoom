import { z } from 'zod'

export const crawlUrlSchema = z
  .string()
  .trim()
  .url()
  .refine((value) => value.startsWith('https://') || value.startsWith('http://'), {
    message: 'Website must be an http(s) URL',
  })

export type CrawlProgressStep =
  | { kind: 'queued'; message: string }
  | { kind: 'fetching'; url: string; message: string }
  | { kind: 'js-shell'; url: string; message: string }
  | { kind: 'extracting'; message: string }
  | { kind: 'done'; message: string }
  | { kind: 'error'; message: string }

export function isLikelyJsShell(html: string): boolean {
  const stripped = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '')
  const text = stripped.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  return text.length < 80
}
