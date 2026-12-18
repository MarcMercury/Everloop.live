import type { Metadata, Viewport } from 'next'
import { Crimson_Text, Inter } from 'next/font/google'
import './globals.css'
import { Navbar } from '@/components/navbar'
import { AuthProfileCheck } from '@/components/auth-profile-check'
import { Toaster } from '@/components/ui/sonner'
import { ConfirmDialogHost } from '@/components/ui/confirm-dialog'
import { Analytics } from '@vercel/analytics/next'
import { SpeedInsights } from '@vercel/speed-insights/next'

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
})

const crimsonText = Crimson_Text({
  subsets: ['latin'],
  weight: ['400', '600', '700'],
  style: ['normal', 'italic'],
  display: 'swap',
  variable: '--font-crimson',
})

export const metadata: Metadata = {
  title: {
    default: 'Everloop — Stories from the Fractured World',
    template: '%s | Everloop',
  },
  description: 'Read canon, build custom quests and recover Shards across eight regions.',
  keywords: ['fantasy RPG', 'shared universe', 'storytelling', 'canon', 'fiction'],
  authors: [{ name: 'Everloop' }],
  creator: 'Everloop',
  openGraph: {
    type: 'website',
    locale: 'en_US',
    siteName: 'Everloop',
    title: 'Everloop — Stories from the Fractured World',
    description: 'Explore the world, build quests and play missions.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Everloop — Stories from the Fractured World',
    description: 'Explore the world, build quests and play missions.',
  },
  robots: {
    index: true,
    follow: true,
  },
}

export const viewport: Viewport = {
  themeColor: '#0f1419',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className="dark h-full" suppressHydrationWarning>
      <body className={`${inter.variable} ${crimsonText.variable} min-h-full flex flex-col`}>
        <Navbar />
        <AuthProfileCheck />
        <main className="flex-1">{children}</main>
        <Toaster />
        <ConfirmDialogHost />
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  )
}
