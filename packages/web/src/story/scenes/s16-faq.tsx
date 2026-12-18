'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import { glTo, revealIn } from '../engine/helpers';
import type { StoryScene } from '../engine/types';

const FAQ_ITEMS = [
  {
    q: 'Does NightProof suppress real vulnerabilities using VEX?',
    a: 'Only when deterministic static AST call-graph tracing proves the vulnerable symbol has infinite hop distance from any entrypoint. Ambiguous dynamic imports or eval() automatically escalate via strictAbstention.',
  },
  {
    q: 'What prevents the coding agent from mutating tests to look green?',
    a: 'Before Tirion runs, Stage 2 records SHA-256 hashes of all existing and newly created reproduction test files into SQLite WAL and enforces .tirion/hooks.json (exit code 2 on test tampering or secret leakage).',
  },
  {
    q: 'How do we know numbers on the ML page are trained on real CVEs?',
    a: 'ml/train_priority_model.py and train_breakage_model.py train on 360k+ live records from FIRST EPSS, OSV.dev, CISA KEV, and deps.dev using a strict 2018-2024 train / 2025-2026 temporal holdout split, served via onnxruntime-node.',
  },
  {
    q: 'What happens if the worker VM crashes or receives SIGKILL at 3:00 AM?',
    a: 'SQLite WAL checkpoints every stage atomically. On systemd restart, NightProof prunes dirty worktrees, increments crash recovery counters, resumes the exact Tirion sessionId, and never replays finished stages.',
  },
  {
    q: 'Can NightProof ever push straight to main without approval?',
    a: 'No. Promotion decisions require an independent-lineage OPR-v1 Quality Gate receipt and land in Future AGI Omega approval Wait Nodes. Merging stays human-gated at 07:00 AM.',
  },
];

function FaqLayer() {
  const base = useId().replace(/:/g, '');
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <div className="faq-panel">
      <div className="grid gap-5 content-start">
        <p className="s-label faq-rv">Engineering &amp; Judge FAQ</p>
        <h2 className="s-display s-m faq-rv">Questions before you trust it</h2>
        <p className="s-body faq-rv max-w-[34ch]">
          Every answer maps directly to runnable code, OpenTelemetry traces, and cryptographic receipts inside the console.
        </p>
        <div className="flex flex-wrap gap-3 pt-2 faq-rv">
          <Link href="/command" className="s-btn">
            <span>Enter Command Center</span>
            <span aria-hidden>-&gt;</span>
          </Link>
          <Link href="/proofs" className="s-btn s-btn-ghost">
            <span>Inspect Hash Ledger</span>
          </Link>
        </div>
        <p className="text-xs font-mono text-[#6f88a8] pt-4 faq-rv">
          NIGHTPROOF · BUILT WITH SONAR TIRION + FUTURE AGI OMEGA · MIT LICENSE
        </p>
      </div>

      <ul className="faq-list faq-rv">
        {FAQ_ITEMS.map((item, i) => {
          const isOpen = openIdx === i;
          return (
            <li key={item.q} className="faq-row">
              <h3>
                <button
                  type="button"
                  id={`${base}-q${i}`}
                  aria-expanded={isOpen}
                  aria-controls={`${base}-a${i}`}
                  onClick={() => setOpenIdx(isOpen ? null : i)}
                >
                  <span className="font-mono text-xs text-[#38bdf8]">0{i + 1}</span>
                  <span>{item.q}</span>
                  <span className="font-mono text-base text-[#38bdf8]" aria-hidden>
                    {isOpen ? '-' : '+'}
                  </span>
                </button>
              </h3>
              {isOpen ? (
                <div id={`${base}-a${i}`} role="region" aria-labelledby={`${base}-q${i}`} className="faq-a">
                  {item.a}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export const faqScene: StoryScene = {
  id: 'faq',
  title: 'Judge FAQ & Enter Console',
  length: 1.6,
  rests: [0.5],
  Layer: FaqLayer,
  build: ({ tl, at, q, gl }) => {
    glTo(tl, gl, { vortex: 0.9, particles: 0.65, camZ: 5.8, bloom: 0.58 }, at, 0.45, 'power1.inOut');
    revealIn(tl, q('.faq-rv'), at + 0.05, { dur: 0.35, stagger: 0.06 });
  },
};
