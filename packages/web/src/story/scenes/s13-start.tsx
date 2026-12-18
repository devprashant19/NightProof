'use client';

import Link from 'next/link';
import { useState } from 'react';
import { fadeOut, glTo, revealIn } from '../engine/helpers';
import type { StoryScene } from '../engine/types';

function CopyPill({ command }: { command: string }) {
  const [done, setDone] = useState(false);

  const onCopy = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(command);
      }
    } catch {
      // Clipboard write may be restricted in headless contexts; still provide visual feedback cleanly
    } finally {
      setDone(true);
      if (typeof window !== 'undefined') {
        window.setTimeout(() => setDone(false), 1600);
      }
    }
  };

  return (
    <div className="st-cmd">
      <span className="text-[#6f88a8] font-mono select-none">$</span>
      <code>{command}</code>
      <button type="button" className={`st-copy ${done ? 'is-done' : ''}`} onClick={() => void onCopy()}>
        {done ? 'Copied' : 'Copy'}
      </button>
    </div>
  );
}

function StartLayer() {
  return (
    <div className="start">
      <div className="grid gap-5 content-center">
        <p className="s-label start-rv">Zero-Touch Verification</p>
        <h2 className="s-display s-m start-rv">Verify every claim in 60 seconds</h2>
        <p className="s-body start-rv max-w-[36ch]">
          Every metric in Mission Control backs directly into deterministic SQLite WAL snapshots, ONNX
          held-out CVEs, and live hash-chained proof receipts.
        </p>
        <div className="flex flex-wrap gap-3 start-rv pt-2">
          <Link href="/command" className="s-btn">
            <span>Open Mission Control</span>
            <span aria-hidden>-&gt;</span>
          </Link>
          <Link href="/ml" className="s-btn s-btn-ghost">
            <span>Inspect ONNX Calibration</span>
          </Link>
          <Link href="/resilience" className="s-btn s-btn-ghost">
            <span>SIGKILL Audit</span>
          </Link>
        </div>
      </div>

      <div className="start-cards">
        <div className="s-glass start-card start-rv">
          <p className="s-label">01 · Full Judge &amp; Security Harness</p>
          <p className="s-body">
            Validates unit invariants, Omega spec simulations, Tirion hooks, hash chains, and anti-self-grading.
          </p>
          <CopyPill command="npm run judge:verify" />
        </div>

        <div className="s-glass start-card start-rv">
          <p className="s-label">02 · Live Pull-the-Plug Chaos Check</p>
          <p className="s-body">
            Fires real SIGKILL mid-Stage-3, resumes the Tirion session from WAL, and asserts zero leaked worktrees.
          </p>
          <CopyPill command="npm run test:pull-the-plug" />
        </div>
      </div>
    </div>
  );
}

export const startScene: StoryScene = {
  id: 'start',
  title: 'Verify in 60 Seconds',
  length: 1.8,
  rests: [0.45],
  Layer: StartLayer,
  build: ({ tl, at, len, q, gl }) => {
    glTo(tl, gl, { vortex: 0.45, particles: 0.5, camZ: 6.4, bloom: 0.5 }, at, 0.45, 'power1.inOut');
    revealIn(tl, q('.start-rv'), at + 0.05, { dur: 0.35, stagger: 0.07 });
    fadeOut(tl, q('.start'), at + len - 0.28, { dur: 0.25 });
  },
};
