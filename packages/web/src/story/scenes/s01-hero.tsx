'use client';

import Link from 'next/link';
import { NightProofMark } from '@/components/NightProofMark';
import { useStoryMetrics } from '../StoryDataContext';
import { fadeOut, glTo } from '../engine/helpers';
import type { StoryScene } from '../engine/types';

function ArrowIcon() {
  return (
    <svg className="s-arrow" viewBox="0 0 16 16" aria-hidden>
      <path d="M4 12L12 4M6 4h6v6" stroke="currentColor" strokeWidth="1.5" fill="none" />
    </svg>
  );
}

function HeroTile({ children, tone }: { children: string; tone: 'cyan' | 'emerald' | 'rose' | 'ink' }) {
  return <span className={`hero-tile tile-${tone}`}>{children}</span>;
}

function HeroLayer() {
  const m = useStoryMetrics();

  return (
    <div className="hero-root">
      <div className="hero-head hero-out">
        <h1 className="hero-title">
          <span className="mask">
            <span className="l1 hero-reveal">Sleep on it.</span>
          </span>
          <span className="mask">
            <span className="l2 hero-reveal">Patches are claims —</span>
          </span>
          <span className="mask">
            <span className="l3 hero-reveal text-[#38bdf8]">we prove them.</span>
          </span>
        </h1>
      </div>

      <div className="hero-side hero-out">
        <p className="hero-lede hero-fade">
          Impossible without <b>Sonar Tirion</b> &amp; <b>Future AGI Omega</b>: Omega orchestrates
          crash-proof shifts while Tirion patches isolated git worktrees under{' '}
          <span className="s-code">SonarQube</span> Quality Gate locks and{' '}
          <span className="s-code">VEX 1.6</span>.
        </p>
        <div className="flex flex-wrap gap-2.5 hero-fade">
          <Link href="/command" className="s-btn">
            <span>Enter Console</span>
            <span aria-hidden>-&gt;</span>
          </Link>
          <Link href="/handover" className="s-btn s-btn-ghost hero-start">
            <span>07:00 Handover</span>
          </Link>
        </div>
      </div>

      <div className="hero-badge hero-out hero-fade">
        <span className="hero-badge-mark">
          <NightProofMark size={30} />
          <span>
            Built with <b>Sonar Tirion + Vortex</b>
            <br />
            Run on <b>Future AGI Omega</b>
          </span>
        </span>
        <p>
          Remove <b>Tirion</b>, <b>SonarQube</b>, or <b>Omega</b> and every Draft PR fails closed —
          zero self-grading, <b>{m.draftPrsReady} PRs verified</b> by dawn.
        </p>
      </div>

      <div className="hero-cards hero-out">
        <Link className="s-glass hero-card hero-fade" href="/proofs">
          <span className="hero-card-k">SonarQube + Tirion Gate</span>
          <ArrowIcon />
          <span className="hero-tiles">
            <HeroTile tone="cyan">OPR</HeroTile>
            <HeroTile tone="emerald">VEX</HeroTile>
            <HeroTile tone="emerald">GATE</HeroTile>
          </span>
          <span className="hero-card-big">
            {m.sonarConditionsOk} of 6 Sonar checks OK, {m.receiptCount} OPR proofs
          </span>
        </Link>

        <Link className="s-glass hero-card hero-fade" href="/resilience">
          <span className="hero-card-k">Future AGI Omega Shift</span>
          <ArrowIcon />
          <span className="hero-tiles">
            <HeroTile tone="ink">{m.unattendedSpanLabel}</HeroTile>
            <HeroTile tone="cyan">WAL</HeroTile>
            <HeroTile tone="emerald">ML</HeroTile>
            <HeroTile tone="rose">-9</HeroTile>
          </span>
          <span className="hero-card-big">
            {m.totalEvents} live events, {m.mlRecordsCount.toLocaleString()} CVEs scored
          </span>
        </Link>
      </div>
    </div>
  );
}

export const heroScene: StoryScene = {
  id: 'hero',
  title: 'The Overnight Kernel',
  length: 1.5,
  rests: [0],
  Layer: HeroLayer,
  build: ({ tl, at, len, q, gl }) => {
    glTo(
      tl,
      gl,
      {
        camZ: 2.6,
        lensY: -0.1,
        lensMelt: 0.75,
        dissolve: 0.45,
        scatter: 0.55,
        beamIn: 0.25,
        beamOut: 1.3,
      },
      at + 0.35,
      len - 0.5,
      'power2.inOut',
    );
    fadeOut(tl, q('.hero-out'), at + len - 0.38, {
      dur: 0.32,
      blur: 10,
      y: -12,
    });
  },
};
