import { describe, expect, it } from 'vitest'
import {
  assembleWaveSpeakers,
  isWeakWave,
  planSearchAngles,
  type WaveHit,
} from '@/lib/agent/in-room-search-wave'

describe('in-room search wave', () => {
  it('plans a few angles from purpose without dumping the whole brief', () => {
    const angles = planSearchAngles({
      purpose: 'Find ops leads who struggle with rider tracking and fleet dispatch in Lagos',
      customerProblem: 'manual logistics follow-ups',
      maxAngles: 3,
    })
    expect(angles.length).toBeGreaterThanOrEqual(2)
    expect(angles.length).toBeLessThanOrEqual(3)
    expect(angles.every((row) => row.query.length >= 2)).toBe(true)
  })

  it('prefers listener targeting pain triggers over generic tokens', () => {
    const angles = planSearchAngles({
      purpose: 'general outreach in a big community',
      customerProblem: 'ops busywork',
      painTriggers: ['rider tracking', 'proof of delivery'],
      offer: 'live fleet dashboard',
      maxAngles: 3,
    })
    expect(angles[0]?.query).toContain('rider')
    expect(angles.some((row) => row.label === 'pain')).toBe(true)
  })

  it('assembles unique speakers ranked by multi-angle hits', () => {
    const hits: WaveHit[] = [
      {
        handle: '1',
        name: 'Ada',
        text: 'need rider tracking',
        time: 't1',
        angle: 'rider',
        source: 'archive',
      },
      {
        handle: '1',
        name: 'Ada',
        text: 'fleet dispatch is messy',
        time: 't2',
        angle: 'fleet',
        source: 'archive',
      },
      {
        handle: '2',
        name: 'Ben',
        text: 'price?',
        time: 't3',
        angle: 'price',
        source: 'archive',
      },
    ]
    const speakers = assembleWaveSpeakers(hits, 10)
    expect(speakers[0]?.handle).toBe('1')
    expect(speakers[0]?.hitCount).toBe(2)
    expect(speakers[0]?.angles).toEqual(['rider', 'fleet'])
    expect(isWeakWave(speakers, 3)).toBe(true)
    expect(isWeakWave(speakers, 2)).toBe(false)
  })
})
