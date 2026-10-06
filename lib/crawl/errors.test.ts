import { describe, expect, it } from 'vitest'
import { AppError } from '@/lib/errors'
import { crawlFailureError, messageForFetchFailure, messageForHttpStatus } from '@/lib/crawl/errors'

describe('crawl error messages', () => {
  it('explains 404 clearly', () => {
    const mapped = messageForHttpStatus(404, 'https://acme.test/missing')
    expect(mapped.kind).toBe('not_found')
    expect(mapped.message).toMatch(/Nothing found/)
    expect(mapped.message).toMatch(/acme\.test/)
  })

  it('explains blocked / forbidden', () => {
    const mapped = messageForHttpStatus(403, 'https://acme.test')
    expect(mapped.kind).toBe('blocked')
    expect(mapped.message).toMatch(/blocked/i)
  })

  it('explains rate limits', () => {
    const mapped = messageForHttpStatus(429, 'https://acme.test')
    expect(mapped.kind).toBe('rate_limited')
    expect(mapped.message).toMatch(/slow down/i)
  })

  it('maps abort to timeout', () => {
    const abort = new Error('The operation was aborted')
    abort.name = 'AbortError'
    const mapped = messageForFetchFailure(abort, 'https://acme.test')
    expect(mapped.kind).toBe('timeout')
    expect(mapped.message).toMatch(/too long/i)
  })

  it('maps DNS failures', () => {
    const mapped = messageForFetchFailure(new Error('getaddrinfo ENOTFOUND acme.test'), 'https://acme.test')
    expect(mapped.kind).toBe('unreachable')
    expect(mapped.message).toMatch(/Could not find/)
  })

  it('preserves AppError messages', () => {
    const error = crawlFailureError('blocked', 'Site blocked us', { status: 403 })
    expect(error).toBeInstanceOf(AppError)
    expect(error.code).toBe('upstream')
    const mapped = messageForFetchFailure(error, 'https://acme.test')
    expect(mapped.message).toBe('Site blocked us')
  })
})
