import { SignUp } from '@clerk/nextjs'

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
        <p className="mb-6 text-center text-[11px] uppercase tracking-[0.22em] text-[var(--muted)]">
          Create workspace
        </p>
        <SignUp routing="path" path="/sign-up" signInUrl="/sign-in" forceRedirectUrl="/onboarding" />
      </div>
    </main>
  )
}
