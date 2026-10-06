import { SWRConfig } from 'swr'
import type { ReactNode } from 'react'

export function SwrProvider({
  children,
  fallback,
}: {
  children: ReactNode
  fallback?: Record<string, unknown>
}) {
  return (
    <SWRConfig
      value={{
        fallback,
        revalidateOnFocus: false,
        shouldRetryOnError: false,
      }}
    >
      {children}
    </SWRConfig>
  )
}
