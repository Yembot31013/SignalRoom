import { randomBytes } from 'node:crypto'

const alphabet = '0123456789abcdefghijklmnopqrstuvwxyz'

export function createId(prefix: string): string {
  const bytes = randomBytes(12)
  let body = ''
  for (const byte of bytes) {
    body += alphabet.charAt(byte % alphabet.length)
  }
  return `${prefix}_${body}`
}
