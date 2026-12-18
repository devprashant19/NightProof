import type { Metadata } from 'next';
import '@fontsource/outfit/300.css';
import '@fontsource/outfit/400.css';
import '@fontsource/outfit/500.css';
import '@fontsource/outfit/600.css';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/caveat/600.css';
import './globals.css';
import { Shell } from '@/components/Shell';
import { Preloader } from '@/components/fx/Preloader';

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
    <html lang="en" className="dark">
      <body className="min-h-[100dvh] bg-[#04070f] text-[#eef6ff] antialiased">
        <Preloader />
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
