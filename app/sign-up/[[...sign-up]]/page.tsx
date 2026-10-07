import Link from 'next/link'
import { SignUp } from '@clerk/nextjs'
import { SignalroomMark, SignalroomWordmark } from '@/components/brand/signalroom-mark'

export default function SignUpPage() {
  return (
    <main className="relative flex min-h-svh items-center justify-center overflow-hidden bg-[var(--cream)] px-4">
      <div
        aria-hidden
        className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-[var(--yellow)] opacity-40 blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-28 -right-16 h-80 w-80 rounded-full bg-[#5bc0eb] opacity-30 blur-3xl"
      />
      <div className="relative z-10 w-full max-w-md">
        <Link href="/" className="mb-6 flex flex-col items-center gap-2.5">
          <SignalroomMark className="size-11 shadow-xs" />
          <SignalroomWordmark className="text-lg" />
        </Link>
        <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" forceRedirectUrl="/onboarding" />
      </div>
    </main>
  )
}
