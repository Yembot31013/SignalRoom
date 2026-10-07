import { classNames } from '@/components/signalroom/ui'

/** Signalroom beacon mark — matches public/icon.svg geometry. */
export function SignalroomMark({
  className,
  title = 'Signalroom',
}: {
  className?: string
  title?: string
}) {
  return (
    <svg
      viewBox="0 0 180 180"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={title}
      className={classNames('block', className)}
    >
      <title>{title}</title>
      <rect width="180" height="180" rx="40" className="fill-[var(--ink)] dark:fill-[#ffc93c]" />
      <circle
        cx="68"
        cy="112"
        r="12"
        className="fill-[var(--yellow)] dark:fill-[#111114]"
      />
      <path
        d="M88 98c14-14 34-18 52-10"
        fill="none"
        strokeWidth="10"
        strokeLinecap="round"
        className="stroke-[var(--yellow)] dark:stroke-[#111114]"
      />
      <path
        d="M82 78c24-24 58-30 88-14"
        fill="none"
        strokeWidth="10"
        strokeLinecap="round"
        className="stroke-[var(--yellow)] dark:stroke-[#111114]"
      />
      <path
        d="M78 56c34-34 82-40 122-16"
        fill="none"
        strokeWidth="10"
        strokeLinecap="round"
        className="stroke-[var(--orange)] dark:stroke-[#c2410c]"
      />
    </svg>
  )
}

export function SignalroomWordmark({ className }: { className?: string }) {
  return (
    <span
      className={classNames(
        'text-[16px] font-black tracking-tight text-[var(--ink)] dark:text-white',
        className,
      )}
    >
      signal<span className="text-[var(--orange)]">room</span>
    </span>
  )
}
