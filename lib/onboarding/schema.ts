import { z } from 'zod'
import { crawlUrlSchema } from '@/lib/crawl/detect'

export const onboardingStartSchema = z.object({
  websiteUrl: crawlUrlSchema,
})
