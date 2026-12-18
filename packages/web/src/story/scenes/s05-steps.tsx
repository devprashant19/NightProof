'use client';

import { fadeOut, glTo, gsap, revealIn } from '../engine/helpers';
import type { StoryScene } from '../engine/types';

const STEPS = [
  {
    n: '01',
    title: 'AST + ONNX Triage',
    body: 'Call-graph reachability + LightGBM calibrated on 360k EPSS/OSV/KEV records silence unreachable CVEs with CycloneDX VEX 1.6.',
    code: '$ nightproof triage --onnx --vex-spec 1.6',
  },
  {
    n: '02',
    title: 'Tirion Worktree Surgery',
    body: 'Headless Tirion writes a failing reproduction test first, patches inside a shallow git worktree, and obeys immutable SHA-256 test locks.',
    code: '$ tirion --format result-json --worktree $WORKTREE',
  },
  {
    n: '03',
    title: 'SonarQube + Omega Proof Gate',
    body: 'Independent SonarCloud Quality Gate receipts sign promotion/decisions.jsonl before any Draft PR enters your 07:00 AM Wait Node queue.',
    code: 'OPR-v1 -> sonar-quality-gate(OK) -> park-draft-pr()',
  },
];

function StepsLayer() {
  return (
    <div className="steps">
      <header className="steps-text">
        <p className="s-label">Autonomous night pipeline</p>
        <h2 className="s-display steps-heading">
          <span>Map. Patch.</span>
          <span>Cryptographically Prove.</span>
        </h2>
        <p className="s-body">
          Three fail-closed stages inside an OS-isolated Linux worker—check-pointed atomically after every step.
        </p>
        <div className="steps-progress" aria-hidden>
          <span className="steps-count">
            <span className="steps-count-roll">
              {STEPS.map((s) => (
                <span key={s.n} className="steps-count-n">
                  {s.n}
                </span>
              ))}
            </span>
            <span className="steps-count-of">/03</span>
          </span>
          <span className="steps-bar">
            {STEPS.map((s) => (
              <i key={s.n} />
            ))}
          </span>
        </div>
      </header>

      <div className="steps-visual">
        <div className="steps-stage">
          <div className="steps-beam" aria-hidden>
            <i className="steps-beam-core" />
            <i className="steps-beam-pool" />
          </div>
          <ol className="steps-stack">
            {STEPS.map((s, i) => (
              <li key={s.n} className="steps-card" style={{ zIndex: STEPS.length - i }}>
                <div className="steps-inner">
                  <span className="steps-n">{s.n}</span>
                  <h3 className="steps-title-card">{s.title}</h3>
                  <p className="s-body">{s.body}</p>
                  <pre className="steps-code">
                    <code>{s.code}</code>
                  </pre>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}

export const stepsScene: StoryScene = {
  id: 'steps',
  title: 'Three-Stage Verification Beam',
  length: 2.1,
  rests: [0.22, 0.52, 0.8],
  Layer: StepsLayer,
  build: ({ tl, at, len, q, gl }) => {
    glTo(tl, gl, { particles: 0.32, bloom: 0.6 }, at, 0.35, 'power1.inOut');
    revealIn(tl, q('.steps-text > *'), at + 0.04, { dur: 0.35, stagger: 0.05 });

    const cards = q('.steps-card');
    const nums = q('.steps-count-n');
    const bars = q('.steps-bar i');

    cards.forEach((c, i) => {
      if (i > 0) gsap.set(c, { autoAlpha: 0, y: 70 });
    });
    nums.forEach((n, j) => {
      if (j > 0) gsap.set(n, { autoAlpha: 0 });
    });

    cards.forEach((c, i) => {
      const t = at + 0.14 + i * 0.54;
      tl.fromTo(
        c,
        { autoAlpha: 0, y: 70, rotationX: 12, scale: 0.94 },
        { autoAlpha: 1, y: 0, rotationX: 0, scale: 1, duration: 0.34, ease: 'expo.out' },
        t,
      );
      if (i > 0) {
        tl.to(cards[i - 1]!, { y: -32, scale: 0.92, autoAlpha: 0, duration: 0.24 }, t);
      }
      nums.forEach((n, j) => {
        tl.to(n, { autoAlpha: j === i ? 1 : 0, duration: 0.16 }, t);
      });
      if (bars[i]) {
        tl.fromTo(bars[i]!, { scaleX: 0.15 }, { scaleX: 1, duration: 0.35 }, t);
      }
    });

    fadeOut(tl, q('.steps-text, .steps-visual'), at + len - 0.3, { dur: 0.25 });
  },
};
