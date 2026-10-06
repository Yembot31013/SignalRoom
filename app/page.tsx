import { auth } from '@clerk/nextjs/server'
import { redirect } from 'next/navigation'
import { listWorkspacesForUser } from '@/lib/repos'

export default async function RootPage() {
  const session = await auth()
  if (!session.userId) redirect('/sign-in')
  const workspaces = await listWorkspacesForUser(session.userId)
  if (workspaces.length === 0) redirect('/onboarding')
  redirect('/docs')
}
