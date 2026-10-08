import { TelegramClient, Api } from 'teleproto'
import { StringSession } from 'teleproto/sessions'
import { sendCode } from 'teleproto/client/auth'
import { computeCheck } from 'teleproto/Password'
import { AppError } from '@/lib/errors'
import { getEnv } from '@/lib/env'
import { getKv } from '@/lib/kv'
import { keys } from '@/lib/repos/keys'
import {
  friendlyTelegramLoginError,
  isTelegramSessionDead,
  telegramRpcCode,
} from '@/lib/channels/telegram-auth-errors'

export type TelegramLoginPending = {
  phone: string
  phoneCodeHash: string
  session: string
  phase: 'code' | 'password'
  passwordHint?: string
}

function pendingKey(connectionId: string): string {
  return `${keys.connection(connectionId)}:tg-login`
}

export async function getTelegramLoginPending(
  connectionId: string,
): Promise<TelegramLoginPending | null> {
  const raw = await getKv().get(pendingKey(connectionId))
  if (!raw || typeof raw !== 'object') return null
  const row = raw as TelegramLoginPending
  if (!row.phone || !row.phoneCodeHash || !row.session) return null
  return row
}

export async function saveTelegramLoginPending(
  connectionId: string,
  pending: TelegramLoginPending,
): Promise<void> {
  await getKv().set(pendingKey(connectionId), pending, { ex: 15 * 60 })
}

export async function clearTelegramLoginPending(connectionId: string): Promise<void> {
  await getKv().del(pendingKey(connectionId))
}

function telegramCredentials(): { apiId: number; apiHash: string } {
  const env = getEnv()
  if (!env.TELEGRAM_API_ID || !env.TELEGRAM_API_HASH) {
    throw new AppError(
      'validation',
      'TELEGRAM_API_ID and TELEGRAM_API_HASH are required for Telegram login.',
    )
  }
  return { apiId: env.TELEGRAM_API_ID, apiHash: env.TELEGRAM_API_HASH }
}

async function openClient(sessionString = ''): Promise<TelegramClient> {
  const { apiId, apiHash } = telegramCredentials()
  const client = new TelegramClient(new StringSession(sessionString), apiId, apiHash, {
    connectionRetries: 3,
    // Login is request/response only — skip update GetState (AuthKeyUnregistered spam).
    autoReconnect: false,
  })
  await client.connect()
  try {
    client.updateManager.stop()
  } catch {
    // Older builds may not expose updateManager the same way.
  }
  return client
}

async function closeClient(client: TelegramClient): Promise<void> {
  try {
    client.updateManager.stop()
  } catch {
    // ignore
  }
  try {
    await client.disconnect()
  } catch {
    // ignore disconnect errors
  }
}

function saveSession(client: TelegramClient): string {
  const saved = client.session.save()
  return typeof saved === 'string' ? saved : String(saved ?? '')
}

function userDisplayName(user: Api.TypeUser | undefined): string | undefined {
  if (!user || !('firstName' in user)) return undefined
  const name = [user.firstName, 'lastName' in user ? user.lastName : '']
    .filter(Boolean)
    .join(' ')
  return name || undefined
}

function loginFailure(error: unknown, fallback: string): AppError {
  const telegramCode = telegramRpcCode(error) || undefined
  return new AppError('validation', friendlyTelegramLoginError(error, fallback), {
    details: telegramCode ? { telegramCode } : undefined,
    cause: error,
  })
}

export async function telegramSendLoginCode(phone: string): Promise<{
  phoneCodeHash: string
  session: string
  isCodeViaApp: boolean
}> {
  const credentials = telegramCredentials()
  const client = await openClient('')
  try {
    const sent = await sendCode(client, credentials, phone)
    if (sent.emailRequired || sent.emailCodeSent) {
      throw new AppError(
        'validation',
        'Telegram asked for email verification on this account. Use an account that can receive an in-app login code, or finish email setup in the official Telegram app first.',
      )
    }
    const session = saveSession(client)
    if (!session) {
      throw new AppError('upstream', 'Telegram session could not be saved after sending the code.')
    }
    return {
      phoneCodeHash: sent.phoneCodeHash,
      session,
      isCodeViaApp: Boolean(sent.isCodeViaApp),
    }
  } catch (error) {
    if (error instanceof AppError) throw error
    throw new AppError(
      'upstream',
      friendlyTelegramLoginError(error, 'Could not send Telegram login code'),
    )
  } finally {
    await closeClient(client)
  }
}

export async function telegramSignInWithCode(input: {
  phone: string
  phoneCodeHash: string
  session: string
  code: string
}): Promise<
  | { ok: true; session: string; displayName?: string }
  | { ok: false; needsPassword: true; session: string; passwordHint?: string }
> {
  if (!input.session) {
    throw new AppError('validation', 'Telegram login session missing. Request a new code.')
  }
  const client = await openClient(input.session)
  try {
    const result = await client.invoke(
      new Api.auth.SignIn({
        phoneNumber: input.phone,
        phoneCodeHash: input.phoneCodeHash,
        phoneCode: input.code.trim(),
      }),
    )
    if (result instanceof Api.auth.AuthorizationSignUpRequired) {
      throw new AppError(
        'validation',
        'This phone is not registered on Telegram yet. Create the account in the official app first.',
      )
    }
    const displayName = userDisplayName(result.user)
    const session = saveSession(client)
    return { ok: true, session, ...(displayName ? { displayName } : {}) }
  } catch (error) {
    if (error instanceof AppError) throw error
    if (telegramRpcCode(error) === 'SESSION_PASSWORD_NEEDED') {
      let passwordHint: string | undefined
      try {
        const pwd = await client.invoke(new Api.account.GetPassword())
        if (pwd.hint) passwordHint = String(pwd.hint)
      } catch {
        // Hint is optional — password step still works without it.
      }
      const session = saveSession(client)
      if (!session) {
        throw new AppError(
          'validation',
          'Telegram login session expired after the code. Request a new code.',
        )
      }
      return {
        ok: false,
        needsPassword: true,
        session,
        ...(passwordHint ? { passwordHint } : {}),
      }
    }
    throw loginFailure(error, 'Login code failed')
  } finally {
    await closeClient(client)
  }
}

export async function telegramSignInWithPassword(input: {
  session: string
  password: string
}): Promise<{ session: string; displayName?: string }> {
  if (!input.session) {
    throw new AppError('validation', 'Telegram login session missing. Request a new code.')
  }
  if (!input.password) {
    throw new AppError('validation', 'Enter your Telegram 2FA cloud password.')
  }
  const client = await openClient(input.session)
  try {
    const passwordSrp = await client.invoke(new Api.account.GetPassword())
    if (!passwordSrp.hasPassword) {
      throw new AppError(
        'validation',
        'Telegram is not asking for a 2FA password on this session. Request a new login code.',
      )
    }
    const passwordCheck = await computeCheck(passwordSrp, input.password)
    const result = await client.invoke(
      new Api.auth.CheckPassword({ password: passwordCheck }),
    )
    if (!(result instanceof Api.auth.Authorization)) {
      throw new AppError('upstream', 'Unexpected Telegram response after 2FA.')
    }
    const displayName = userDisplayName(result.user)
    const session = saveSession(client)
    if (!session) {
      throw new AppError('upstream', 'Telegram session could not be saved after 2FA.')
    }
    return { session, ...(displayName ? { displayName } : {}) }
  } catch (error) {
    if (error instanceof AppError) throw error
    throw loginFailure(error, '2FA password failed')
  } finally {
    await closeClient(client)
  }
}

export async function telegramClientFromSession(sessionRef: string): Promise<TelegramClient> {
  return openClient(sessionRef)
}
