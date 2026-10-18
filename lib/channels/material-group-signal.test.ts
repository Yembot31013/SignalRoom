import { describe, expect, it } from 'vitest'
import { decideMaterialGroupSignal } from '@/lib/channels/material-group-signal'

describe('decideMaterialGroupSignal', () => {
  it('ignores chatter and duplicate signals', () => {
    expect(
      decideMaterialGroupSignal({
        latestText: 'From where?',
        hasPriorJudgment: true,
        priorSnippet: 'Mile 2 to Lekki',
      }).action,
    ).toBe('ignore')

    expect(
      decideMaterialGroupSignal({
        latestText: 'Mile 2 to Lekki, DM best price only if you are close.',
        hasPriorJudgment: true,
        priorSignalQuote: 'Mile 2 to Lekki, DM best price only if you are close.',
      }).action,
    ).toBe('ignore')
  })

  it('reconsiders strong new angles and first judgments', () => {
    expect(
      decideMaterialGroupSignal({
        latestText: 'Mile 2 to Ikorodu / VGC — DM best price',
        hasPriorJudgment: false,
        memberName: 'ADL Express',
      }).action,
    ).toBe('reconsider')

    expect(
      decideMaterialGroupSignal({
        latestText: 'JOIN OUR TEAM FOR IMMEDIATE EMPLOYMENT — riders needed',
        hasPriorJudgment: true,
        priorSnippet: 'Mile 2 to Lekki DM price',
        memberName: 'ADL Express',
      }).action,
    ).toBe('reconsider')
  })

  it('keeps mild crumbs for later without forcing a rewrite', () => {
    expect(
      decideMaterialGroupSignal({
        latestText: 'Still covering Lekki this week',
        hasPriorJudgment: true,
        priorSnippet: 'We are available for Lagos jobs',
        memberName: 'Fleet Co',
      }).action,
    ).toBe('keep')
  })
})
