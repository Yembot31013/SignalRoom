import { describe, expect, it } from 'vitest'
import { fieldLabel, gapLabels } from '@/lib/onboarding/field-labels'

describe('field labels', () => {
  it('maps schema paths to salesperson language', () => {
    expect(fieldLabel('commercial.pricing')).toBe('Pricing')
    expect(fieldLabel('icp.decisionMakers')).toBe('Buyers')
    expect(gapLabels(['commercial.pricing', 'product.proof'])).toEqual(['Pricing', 'Proof'])
  })
})
