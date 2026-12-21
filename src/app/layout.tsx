import type { Metadata, Viewport } from 'next';
import './globals.css';
import Starfield from '@/components/Starfield';
import Nav from '@/components/Nav';
import { SessionProvider } from '@/components/Session';

export const metadata: Metadata = {
  title: {
    default: 'QRILLION — Think beyond the known.',
    template: '%s · QRILLION',
  },
  description:
    'A scientific rarity game. Answer open-ended prompts in chemistry, physics, '
    + 'quantum mechanics, mathematics and cosmology — the rarer your correct '
    + 'answer, the more it is worth.',
  applicationName: 'QRILLION',
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: '#04050a',
  colorScheme: 'dark',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        {/* Skip link first in the DOM: keyboard users should not have to
            tab through the whole nav to reach a question. */}
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50
                     focus:rounded-lg focus:bg-violet focus:px-4 focus:py-2 focus:text-sm focus:text-white"
        >
          Skip to content
        </a>
        <Starfield />
        <SessionProvider>
          <Nav />
          <main id="main">{children}</main>
        </SessionProvider>
      </body>
    </html>
  );
}
