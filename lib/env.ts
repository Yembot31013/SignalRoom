import { z } from 'zod'

const emptyToUndefined = (value: unknown): unknown => {
  if (typeof value !== 'string') return value
  const trimmed = value.trim()
  return trimmed.length === 0 ? undefined : trimmed
}

const optionalString = z.preprocess(emptyToUndefined, z.string().min(1).optional())

/** Empty env values must not coerce to 0 — that fails `.positive()` and breaks onboarding. */
const optionalPositiveInt = z.preprocess(
  emptyToUndefined,
  z.coerce.number().int().positive().optional(),
)
const optionalNonNegativeInt = z.preprocess(
  emptyToUndefined,
  z.coerce.number().int().nonnegative().optional(),
)

const appModeSchema = z.enum(['demo', 'production'])
const wassenderPlanIdSchema = z.enum(['trial', 'basic', 'pro', 'plus', 'business'])
const telegramPlanSchema = z.enum(['cautious', 'standard', 'aggressive'])

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_MODE: appModeSchema.default('demo'),

  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: optionalString,
  CLERK_SECRET_KEY: optionalString,
  NEXT_PUBLIC_CLERK_SIGN_IN_URL: z.string().default('/sign-in'),
  NEXT_PUBLIC_CLERK_SIGN_UP_URL: z.string().default('/sign-up'),

  UPSTASH_REDIS_REST_URL: optionalString,
  UPSTASH_REDIS_REST_TOKEN: optionalString,

  BLOB_READ_WRITE_TOKEN: optionalString,

  GOOGLE_GENERATIVE_AI_API_KEY: optionalString,
  GEMINI_API_KEY: optionalString,
  OPENAI_API_KEY: optionalString,

  WASSENDER_API_KEY: optionalString,
  WASSENDER_WEBHOOK_SECRET: optionalString,
  APP_URL: optionalString,
  WASSENDER_PLAN: z.preprocess((value) => {
    const trimmed = emptyToUndefined(value)
    if (trimmed === undefined) return 'basic'
    if (trimmed === 'starter') return 'basic'
    if (trimmed === 'growth' || trimmed === 'professional') return 'pro'
    if (trimmed === 'unlimited' || trimmed === 'enterprise') return 'business'
    return trimmed
  }, wassenderPlanIdSchema),
  WASSENDER_MSGS_PER_MINUTE: optionalPositiveInt,
  WASSENDER_MSGS_PER_DAY: optionalPositiveInt,
  WASSENDER_DM_MIN_GAP_MS: optionalNonNegativeInt,
  WASSENDER_GROUP_DAILY_DM_CAP: optionalPositiveInt,

  TELEGRAM_API_ID: optionalPositiveInt,
  TELEGRAM_API_HASH: optionalString,
  TELEGRAM_PLAN: telegramPlanSchema.default('cautious'),
  TELEGRAM_MSGS_PER_MINUTE: optionalPositiveInt,
  TELEGRAM_MSGS_PER_DAY: optionalPositiveInt,
  TELEGRAM_DM_MIN_GAP_MS: optionalNonNegativeInt,
  TELEGRAM_GROUP_DAILY_DM_CAP: optionalPositiveInt,

  CRON_SECRET: optionalString,
  SESSION_ENCRYPTION_KEY: optionalString,

  CRAWL_MAX_PAGES: z.coerce.number().int().positive().default(40),
  CRAWL_TIMEOUT_MS: z.coerce.number().int().positive().default(15_000),
})

export type Env = z.infer<typeof envSchema>
export type AppMode = z.infer<typeof appModeSchema>
export type WassenderPlan = z.infer<typeof wassenderPlanIdSchema>
export type TelegramPlan = z.infer<typeof telegramPlanSchema>

let cached: Env | undefined

export function parseEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const parsed = envSchema.safeParse(source)
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ')
    throw new Error(`Invalid environment: ${details}`)
  }
  return parsed.data
}

export function getEnv(): Env {
  if (!cached) {
    cached = parseEnv()
  }
  return cached
}

export function resetEnvCache(): void {
  cached = undefined
}

export function isDemoMode(env: Env = getEnv()): boolean {
  return env.APP_MODE === 'demo'
}

export const wassenderPlanValues = wassenderPlanIdSchema.options
export const telegramPlanValues = telegramPlanSchema.options
