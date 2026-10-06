import { auth } from '@clerk/nextjs/server'
import { AppError } from '@/lib/errors'

export async function requireUserId(): Promise<string> {
  const session = await auth()
  if (!session.userId) {
    throw new AppError('unauthorized', 'Sign in to continue')
  }
  return session.userId
}
