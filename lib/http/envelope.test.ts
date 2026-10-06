import { describe, expect, it } from 'vitest'
import { readApiEnvelope } from '@/lib/http/envelope'

describe('readApiEnvelope', () => {
  it('returns data on success', () => {
    const envelope = readApiEnvelope({ success: true, data: { id: '1' }, error: null })
    expect(envelope).toEqual({ success: true, data: { id: '1' }, error: null })
  })

  it('rejects payloads without success', () => {
    expect(readApiEnvelope({ data: {} })).toBeNull()
  })
})
