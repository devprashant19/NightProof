'use client';

import Link from 'next/link';
import { fadeOut, glTo, revealIn } from '../engine/helpers';
import type { StoryScene } from '../engine/types';

function HeroLayer() {
  return (
    <div className="hero-wrap">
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
        Omega&apos;s fail-closed governance kernel—silencing unreachable CVEs with CycloneDX VEX 1.6
        and parking only Sonar-green Draft PRs by 07:00 AM.
      </p>

      <div className="hero-actions hero-fade">
        <Link href="/command" className="s-btn">
          <span>Enter Command Center</span>
          <span aria-hidden>-&gt;</span>
        </Link>
        <Link href="/handover" className="s-btn s-btn-ghost">
          <span>07:00 AM Handover</span>
        </Link>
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
  rests: [0.04],
  Layer: HeroLayer,
  build: ({ tl, at, len, q, gl }) => {
    revealIn(tl, q('.hero-reveal'), at + 0.02, { dur: 0.4, stagger: 0.08, y: 40 });
    glTo(
      tl,
      gl,
      {
        lensX: 1.35,
        lensMelt: 0.55,
        scatter: 0.45,
        dissolve: 0.35,
        beamIn: 0.65,
        beamOut: 1.25,
        camZ: 5.5,
      },
      at + 0.35,
      len - 0.5,
      'power1.inOut',
    );
    fadeOut(tl, q('.hero-title, .hero-sub, .hero-actions, .hero-kicker, .hero-scroll-hint'), at + len - 0.32, {
      dur: 0.28,
    });
  },
};
