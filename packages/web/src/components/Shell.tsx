'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { SnapshotModeBanner } from '@/components/SnapshotModeBanner';
import {
  Pulse,
  Brain,
  ChartLineUp,
  CheckSquareOffset,
  Cpu,
  FirstAidKit,
  GitBranch,
  Key,
  List,
  ShieldCheck,
  SunHorizon,
  TerminalWindow,
  X,
} from '@phosphor-icons/react';

const NAV_ITEMS = [
  { href: '/', label: 'Command Center', icon: Pulse },
  { href: '/handover', label: '07:00 Handover', icon: SunHorizon },
  { href: '/reachability', label: 'AST & VEX 1.6', icon: GitBranch },
  { href: '/surgery', label: 'Tirion Surgery', icon: FirstAidKit },
  { href: '/proofs', label: 'Proof Ledger', icon: ShieldCheck },
  { href: '/resilience', label: 'SIGKILL Audit', icon: TerminalWindow },
  { href: '/memory', label: 'Governed Memory', icon: Brain },
  { href: '/ml', label: 'ML Calibration', icon: ChartLineUp },
  { href: '/telemetry', label: 'OTel & Scale', icon: Cpu },
  { href: '/governance', label: 'Hooks & Savings', icon: Key },
  { href: '/approvals', label: 'Wait Nodes', icon: CheckSquareOffset },
] as const;

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-[100dvh] flex flex-col lg:flex-row bg-[#090d16]">
      <header className="lg:hidden flex items-center justify-between px-4 py-3 border-b border-slate-800/80 bg-[#0b111e]">
        <div className="flex items-center gap-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
          <span className="font-mono text-sm font-semibold tracking-tight text-slate-100">
            NIGHTPROOF
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-label="Toggle navigation"
          className="p-2 rounded-md border border-slate-800 text-slate-300 hover:bg-slate-800/60"
        >
          {mobileOpen ? <X size={18} /> : <List size={18} />}
        </button>
      </header>

      <aside
        className={`${
          mobileOpen ? 'block' : 'hidden'
        } lg:block w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-slate-800/80 bg-[#0b111e]`}
      >
        <div className="hidden lg:flex items-center justify-between px-5 py-5 border-b border-slate-800/80">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              <span className="font-mono text-sm font-bold tracking-wider text-slate-100">
                NIGHTPROOF
              </span>
            </div>
            <p className="mt-1 text-[11px] font-mono text-slate-500">
              TIRION + OMEGA CONTROL
            </p>
          </div>
        </div>

        <nav className="p-3 space-y-1" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-md text-sm transition-colors ${
                  active
                    ? 'bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 font-medium'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/40 border border-transparent'
                }`}
              >
                <Icon size={17} weight={active ? 'fill' : 'regular'} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="px-5 py-4 mt-4 border-t border-slate-800/80 text-[11px] font-mono text-slate-500 space-y-1.5">
          <div className="flex items-center justify-between">
            <span>PROOF GATE</span>
            <span className="text-emerald-400">FAIL-CLOSED</span>
          </div>
          <div className="flex items-center justify-between">
            <span>LEDGER</span>
            <span className="text-slate-300">SHA-256</span>
          </div>
          <div className="flex items-center justify-between">
            <span>VEX SPEC</span>
            <span className="text-slate-300">CycloneDX 1.6</span>
          </div>
        </div>
      </aside>

      <main className="flex-1 min-w-0">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          <SnapshotModeBanner />
          {children}
        </div>
      </main>
    </div>
  );
}
