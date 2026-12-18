'use client';

import Link from 'next/link';
import { fadeOut, glTo } from '../engine/helpers';
import type { StoryScene } from '../engine/types';

function HeroLayer() {
  return (
    <div className="hero-wrap">
      <div className="hero-col">
        <p className="hero-kicker hero-fade">
          <span className="hero-kicker-dot" aria-hidden />
          <span>TIRION VORTEX + FUTURE AGI OMEGA · UNATTENDED NIGHT SHIFT</span>
        </p>

        <h1 className="s-display s-xl hero-title">
          <span className="mask">
            <span className="hero-reveal">Sleep on it.</span>
          </span>
          <span className="mask">
            <span className="hero-reveal text-[#38bdf8]">Wake to proof.</span>
          </span>
        </h1>

        <p className="s-body hero-sub hero-fade">
          NightProof dispatches Sonar&apos;s Tirion into isolated git worktrees inside Future AGI
          Omega&apos;s fail-closed governance kernel—silencing unreachable CVEs with CycloneDX VEX
          1.6 and parking only Sonar-green Draft PRs by 07:00 AM.
        </p>

        <div className="hero-actions hero-fade">
          <Link href="/command" className="s-btn">
            <span>Enter Command Center</span>
            <span aria-hidden>-&gt;</span>
          </Link>
          <Link href="/handover" className="s-btn s-btn-ghost">
            <span>07:00 AM Handover</span>
          </Link>
          <Link href="/proofs" className="s-btn s-btn-ghost">
            <span>Audit Proofs</span>
          </Link>
        </div>

        <div className="hero-metrics hero-fade">
          <div className="hero-metric">
            <span className="hero-metric-v">387,557</span>
            <span className="hero-metric-k">Real CVEs in ONNX Corpus</span>
          </div>
          <div className="hero-metric">
            <span className="hero-metric-v text-[#34f5a5]">6h 02m</span>
            <span className="hero-metric-k">Verified Overnight Log</span>
          </div>
          <div className="hero-metric">
            <span className="hero-metric-v text-[#38bdf8]">0.9699</span>
            <span className="hero-metric-k">Holdout ROC-AUC</span>
          </div>
        </div>
      </div>

      <p className="hero-scroll-hint hero-fade">
        <span>Scroll to inspect the kernel</span>
        <span aria-hidden>v</span>
      </p>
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
        lensX: 1.75,
        lensMelt: 0.65,
        scatter: 0.45,
        dissolve: 0.35,
        beamIn: 0.5,
        beamOut: 1.25,
        camZ: 5.7,
      },
      at + 0.3,
      len - 0.55,
      'power1.inOut',
    );
    fadeOut(tl, q('.hero-col, .hero-scroll-hint'), at + len - 0.34, {
      dur: 0.28,
    });
  },
};
