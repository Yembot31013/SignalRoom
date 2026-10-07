import { ClerkProvider } from '@clerk/nextjs'
import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { SwrProvider } from '@/components/providers/swr-provider'
import './globals.css'

export const metadata: Metadata = {
  title: {
    default: 'Signalroom — Lead intelligence workspace',
    template: '%s · Signalroom',
  },
  description:
    'Listen in group chats, approve outreach into local send windows, and turn intent into booked conversations.',
  applicationName: 'Signalroom',
  authors: [{ name: 'Signalroom' }],
  icons: {
    icon: [
      {
        url: '/icon-light-32x32.png',
        media: '(prefers-color-scheme: light)',
        sizes: '32x32',
        type: 'image/png',
      },
      {
        url: '/icon-dark-32x32.png',
        media: '(prefers-color-scheme: dark)',
        sizes: '32x32',
        type: 'image/png',
      },
      {
        url: '/icon.svg',
        type: 'image/svg+xml',
      },
    ],
    apple: [{ url: '/apple-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    title: 'Signalroom',
    description:
      'Lead intelligence workspace — listen, approve, and send outreach in-window.',
    siteName: 'Signalroom',
    type: 'website',
    images: [{ url: '/apple-icon.png', width: 180, height: 180, alt: 'Signalroom' }],
  },
  twitter: {
    card: 'summary',
    title: 'Signalroom',
    description:
      'Lead intelligence workspace — listen, approve, and send outreach in-window.',
    images: ['/apple-icon.png'],
  },
}

export const viewport: Viewport = {
  colorScheme: 'dark light',
  themeColor: '#0e0e11',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <ClerkProvider
      signInUrl="/sign-in"
      signUpUrl="/sign-up"
      signInFallbackRedirectUrl="/dashboard"
      signUpFallbackRedirectUrl="/onboarding"
      afterSignOutUrl="/sign-in"
    >
      <html lang="en" className="dark" suppressHydrationWarning>
        <head>
          <link rel="preconnect" href="https://fonts.googleapis.com" />
          <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
          <link
            href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap"
            rel="stylesheet"
          />
          <script
            dangerouslySetInnerHTML={{
              __html: `
              try {
                const storedTheme = localStorage.getItem('signalroom-theme');
                if (storedTheme === 'light') {
                  document.documentElement.classList.remove('dark');
                } else {
                  document.documentElement.classList.add('dark');
                }
              } catch (e) {
                document.documentElement.classList.add('dark');
              }
            `,
            }}
          />
        </head>
        <body className="antialiased bg-[var(--cream)] text-[var(--ink)]">
          <SwrProvider>{children}</SwrProvider>
          {process.env.NODE_ENV === 'production' && <Analytics />}
        </body>
      </html>
    </ClerkProvider>
  )
}
