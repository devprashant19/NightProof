import type { Metadata } from 'next';
import { Geist, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { Shell } from '@/components/Shell';

const geistSans = Geist({
  subsets: ['latin'],
  variable: '--font-sans',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-mono',
});

export const metadata: Metadata = {
  title: 'NightProof | Autonomous CVE Reachability & Proof Mission Control',
  description:
    'Crash-safe multi-agent security engineering crew built on Sonar Tirion, SonarQube Cloud, and Future AGI Omega.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${jetbrainsMono.variable} dark`}>
      <body className="min-h-[100dvh] bg-[#090d16] text-slate-200 font-sans antialiased">
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
