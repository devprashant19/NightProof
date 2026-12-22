'use client';

import { motion } from 'framer-motion';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { List, X } from '@phosphor-icons/react';
import { NightProofMark } from '@/components/NightProofMark';
import { SnapshotModeBanner } from '@/components/SnapshotModeBanner';
import { SceneSweep } from '@/components/fx/Transitions';
import { TWEEN } from '@/lib/motion';
import { API_BASE } from '@/lib/api';

const NAV_ITEMS = [
  { href: '/command', label: 'Command' },
  { href: '/handover', label: 'Handover' },
  { href: '/reachability', label: 'AST & VEX' },
  { href: '/surgery', label: 'Surgery' },
  { href: '/proofs', label: 'Proofs' },
  { href: '/resilience', label: 'SIGKILL' },
  { href: '/memory', label: 'Memory' },
  { href: '/ml', label: 'ML' },
  { href: '/telemetry', label: 'OTel' },
  { href: '/governance', label: 'Hooks' },
  { href: '/approvals', label: 'Approvals' },
] as const;

function useLiveStreamStatus(): boolean {
  const [live, setLive] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !API_BASE) return;
    let alive = true;
    const poll = () =>
      fetch(`${API_BASE}/api/benchmark`)
        .then((r) => {
          if (alive) setLive(r.ok);
        })
        .catch(() => {
          if (alive) setLive(false);
        });
    void poll();
    const id = window.setInterval(poll, 12000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, []);

  return live;
}

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const live = useLiveStreamStatus();

  if (pathname === '/') {
    return <>{children}</>;
  }

  return (
    <div className="console-ambient">
      <SceneSweep key={pathname} />

      <header className="ah">
        <div className="ah-inner">
          <Link href="/" className="ah-brand" aria-label="NightProof Overview">
            <NightProofMark size={26} />
            <span className="ah-word">NightProof</span>
          </Link>

          <nav aria-label="Primary" className="ah-nav hidden lg:flex">
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className="ah-link"
                >
                  {active ? (
                    <motion.span className="ah-marker" layoutId="nav-marker" transition={TWEEN} />
                  ) : null}
                  <span className="ah-label">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="ah-right">
            <Link href="/" className="ah-story hidden sm:inline-flex" aria-label="Back to WebGL Story">
              <span aria-hidden>&lt;-</span>
              <span>Overview</span>
            </Link>

            <Link
              href="/command"
              className={`ah-live ${live ? 'on' : ''}`}
              aria-label={live ? 'Live backend online' : 'Live API unconfirmed'}
            >
              <span className="ah-live-dot" aria-hidden />
              <span className="hidden md:inline">{live ? 'LIVE API' : 'API UNCONFIRMED'}</span>
            </Link>

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle navigation"
              className="lg:hidden p-2 rounded-full border border-[rgba(125,211,252,0.22)] text-slate-200 hover:border-[#38bdf8]"
            >
              {mobileOpen ? <X size={16} /> : <List size={16} />}
            </button>
          </div>
        </div>

        {mobileOpen ? (
          <div className="lg:hidden mt-2 p-3 glass bg-[#080e1c]/95 pointer-events-auto grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            {NAV_ITEMS.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`px-3 py-2 rounded-xl text-xs font-mono border ${
                    active
                      ? 'border-sky-400/50 bg-sky-400/15 text-sky-200'
                      : 'border-white/10 text-slate-300'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        ) : null}
      </header>

      <main className="max-w-[1440px] mx-auto px-5 sm:px-8 lg:px-12 pb-20 pt-4 space-y-6">
        <SnapshotModeBanner />
        {children}
      </main>
    </div>
  );
}
