'use client';

import Link from 'next/link';
import { useState } from 'react';
import { NightProofMark } from '@/components/NightProofMark';
import type { EngineState } from './engine/StoryEngine';
import type { StoryScene } from './engine/types';

const TOP_LINKS = [
  { href: '/command', label: 'Command' },
  { href: '/handover', label: 'Handover' },
  { href: '/reachability', label: 'AST & VEX' },
  { href: '/proofs', label: 'Proofs' },
  { href: '/ml', label: 'ML' },
  { href: '/telemetry', label: 'OTel' },
] as const;

export function StoryChrome({
  api,
  scenes,
}: {
  api: EngineState;
  scenes: StoryScene[];
}) {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <>
      <header className="s-header">
        <Link href="/" className="s-brand" aria-label="NightProof Overview">
          <NightProofMark size={28} spin={api.progress * 180} />
          <span>NightProof</span>
        </Link>

        <nav className="s-top-nav" aria-label="Console Shortcuts">
          <button
            type="button"
            onClick={() => api.jumpTo(0)}
            className="s-top-nav-item is-active"
          >
            Overview
          </button>
          {TOP_LINKS.map((item) => (
            <Link key={item.href} href={item.href} className="s-top-nav-item">
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="s-header-r">
          <button
            type="button"
            className="s-menu-btn"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <span>{menuOpen ? 'Close' : 'Chapters'}</span>
          </button>
          <Link href="/command" className="s-btn s-header-cta">
            <span className="hidden sm:inline">Open the console</span>
            <span className="sm:hidden">Console</span>
            <span aria-hidden>-&gt;</span>
          </Link>
        </div>
      </header>

      {menuOpen ? (
        <div
          className="fixed inset-x-0 top-20 z-50 mx-auto max-w-xl px-5"
          role="dialog"
          aria-label="Story Chapters"
        >
          <div className="s-glass p-4 grid grid-cols-1 sm:grid-cols-2 gap-2 bg-[#080e1c]/95">
            {scenes.map((sc, idx) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  api.jumpTo(idx);
                }}
                className={`text-left px-3.5 py-2.5 rounded-xl text-xs font-mono border transition-colors ${
                  api.activeScene === idx
                    ? 'border-sky-400/50 bg-sky-400/15 text-sky-200'
                    : 'border-white/10 text-slate-300 hover:border-sky-400/35 hover:text-white'
                }`}
              >
                <span className="text-sky-400 mr-2">0{idx + 1}</span>
                {sc.title}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="s-nav" aria-label="Story progress">
        <span>
          0{api.activeScene + 1}/0{scenes.length}
        </span>
        <span className="s-nav-bar" aria-hidden>
          <span
            className="s-nav-fill"
            style={{ transform: `scaleX(${Math.max(0.06, api.progress)})` }}
          />
        </span>
        <span className="s-nav-pct">{Math.round(api.progress * 100)}%</span>
        <span>{scenes[api.activeScene]?.title ?? ''}</span>
      </div>
    </>
  );
}
