import type { Metadata } from 'next';
import { Caveat, IBM_Plex_Mono, IBM_Plex_Sans, Outfit } from 'next/font/google';
import './globals.css';
import { Shell } from '@/components/Shell';
import { Preloader } from '@/components/fx/Preloader';

const outfit = Outfit({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600'],
  variable: '--font-outfit',
});

const plexSans = IBM_Plex_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-ibm-plex-sans',
});

const plexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-ibm-plex-mono',
});

const caveat = Caveat({
  subsets: ['latin'],
  weight: ['600'],
  variable: '--font-caveat',
});

export const metadata: Metadata = {
  title: 'NightProof | Autonomous Overnight Remediation & Cryptographic Proof Engine',
  description:
    'Built with Sonar Tirion + Vortex and orchestrated on Future AGI Omega: wake up to AST-proven VEX silences, worktree surgery patches, and hash-chained Quality Gate receipts.',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180' }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${outfit.variable} ${plexSans.variable} ${plexMono.variable} ${caveat.variable} dark`}
    >
      <body className="min-h-[100dvh] bg-[#04070f] text-[#eef6ff] antialiased">
        <Preloader />
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
