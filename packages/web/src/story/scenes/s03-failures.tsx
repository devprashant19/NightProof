'use client';

import { cornerFlyIn, fadeOut, glTo, revealIn } from '../engine/helpers';
import type { StoryScene } from '../engine/types';

interface FailureCard {
  code: string;
  verdict: string;
  tone: 'gap' | 'seen';
  name: string;
  snippet: string;
  sentence: string;
  claimD: string;
  seenD: string;
  gapX: number;
  note: string;
}

const FAILURES: FailureCard[] = [
  {
    code: 'NP-01',
    verdict: 'blocked',
    tone: 'gap',
    name: 'Unreachable SemVer churn',
    snippet: `// Dependabot opens 80 PRs overnight\nimport { parseSafe } from 'pkg/safe';\n// vulnerable fn never called`,
    sentence: 'Blind bots upgrade unreachable transitive dependencies and break production builds for zero real risk.',
    claimD: 'M0 24 L95 24 L165 24 L235 24',
    seenD: 'M0 74 L95 74 L165 62 L235 62',
    gapX: 165,
    note: 'dead code silenced',
  },
  {
    code: 'NP-02',
    verdict: 'halted',
    tone: 'gap',
    name: 'Test assertion tampering',
    snippet: `// Rogue LLM deletes failing expect()\n- expect(sanitize(x)).toBe('safe')\n+ expect(true).toBe(true)`,
    sentence: 'NightProof locks every test file hash in SQLite WAL before Tirion starts—any test edit exits non-zero.',
    claimD: 'M0 24 L110 24 L175 18 L235 18',
    seenD: 'M0 74 L110 74 L175 74 L235 74',
    gapX: 175,
    note: 'SHA-256 lock',
  },
  {
    code: 'NP-03',
    verdict: 'denied',
    tone: 'gap',
    name: 'Self-graded hallucination',
    snippet: `judge: "looks safe to me"\nreceipt.issuer === subject.actor\n// DENIED: independent lineage only`,
    sentence: 'Future AGI Omega rejects any receipt issued by the coder actor; SonarQube Vortex must verify in clean lineage.',
    claimD: 'M0 24 L80 24 L145 14 L235 14',
    seenD: 'M0 74 L80 74 L145 74 L235 74',
    gapX: 145,
    note: 'non-self-grading',
  },
  {
    code: 'NP-04',
    verdict: 'verified',
    tone: 'seen',
    name: 'SIGKILL mid-flight survival',
    snippet: `kill -9 $WORKER_PID\n# Stage 3 state intact in SQLite WAL\nnightproof resume -> 0 lost stages`,
    sentence: 'Crash recovery resumes exact Tirion session IDs and cleans orphaned git worktrees automatically.',
    claimD: 'M0 24 L100 24 L135 24 L235 24',
    seenD: 'M0 74 L100 74 L135 26 L235 26',
    gapX: 135,
    note: '0 stages lost',
  },
];

function FailureTrace({ f }: { f: FailureCard }) {
  const clip = `np-clip-${f.code}`;
  return (
    <svg className="lies-trace" viewBox="0 0 240 94" role="img" aria-label={`Trace for ${f.name}`}>
      <defs>
        <clipPath id={clip}>
          <rect className="lies-clip" x="0" y="0" width="240" height="94" />
        </clipPath>
      </defs>
      <line className="lies-rail" x1="0" x2="240" y1="34" y2="34" />
      <line className="lies-rail" x1="0" x2="240" y1="74" y2="74" />
      <text className="lies-ch lies-ch-a" x="0" y="9">agent claim</text>
      <text className="lies-ch lies-ch-g" x="0" y="51">kernel proof</text>
      <g clipPath={`url(#${clip})`}>
        <g className="lies-mark">
          <line x1={f.gapX} x2={f.gapX} y1="12" y2="82" />
          <text x={f.gapX} y="92" textAnchor="middle">{f.note}</text>
        </g>
        <path d={f.claimD} className="lies-line lies-line-a" />
        <path d={f.seenD} className={`lies-line ${f.tone === 'seen' ? 'lies-line-g' : 'lies-line-r'}`} />
        {f.tone === 'gap' ? (
          <path className="lies-cross" d={`M${f.gapX - 4} 58 l8 8 M${f.gapX + 4} 58 l-8 8`} />
        ) : null}
      </g>
    </svg>
  );
}

function FailuresLayer() {
  return (
    <div className="lies">
      <header className="lies-text">
        <p className="s-label">Where naive agents lie</p>
        <h2 className="s-display lies-title">
          Four traps that break<br />overnight autofix
        </h2>
        <p className="lies-lede">
          Standard AI PR bots mutate tests, hallucinate passes, or panic on crashes. NightProof enforces hard kernel gates at every stage.
        </p>
        <ul className="lies-legend" aria-label="Trace legend">
          <li>
            <i className="lg-a" />
            <span><b>Claim</b> what an unconstrained model asserts</span>
          </li>
          <li>
            <i className="lg-g" />
            <span><b>Proof</b> what AST, SQLite WAL &amp; SonarQube verify</span>
          </li>
        </ul>
      </header>

      <div className="lies-track">
        <ol className="lies-row">
          {FAILURES.map((f) => (
            <li key={f.code} className="s-glass lies-card">
              <div className="lies-card-top">
                <span className="lies-code">{f.code}</span>
                <span className={`lies-verdict tone-${f.tone}`}>{f.verdict}</span>
              </div>
              <h3 className="s-display lies-name">{f.name}</h3>
              <FailureTrace f={f} />
              <pre className="lies-snippet">
                <code>{f.snippet}</code>
              </pre>
              <p className="lies-sentence">{f.sentence}</p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

export const failuresScene: StoryScene = {
  id: 'failures',
  title: 'Four Overnight Failure Modes',
  length: 2.0,
  rests: [0.42, 0.8],
  Layer: FailuresLayer,
  build: ({ tl, at, len, q, gl }) => {
    glTo(tl, gl, { particles: 0.48, galaxySpread: 0.8, camZ: 7.2 }, at, 0.35, 'power1.inOut');
    revealIn(tl, q('.lies-text > *'), at + 0.04, { dur: 0.34, stagger: 0.05 });
    cornerFlyIn(tl, q('.lies-card'), at + 0.12, { dur: 0.32, stagger: 0.08 });
    q('.lies-clip').forEach((r, i) => {
      tl.fromTo(r, { attr: { width: 0 } }, { attr: { width: 240 }, duration: 0.3, ease: 'power1.inOut' }, at + 0.25 + i * 0.08);
    });
    tl.fromTo(q('.lies-row'), { '--drift': 0 }, { '--drift': 1, duration: 0.75, ease: 'power1.inOut' }, at + 0.82);
    fadeOut(tl, q('.lies-text, .lies-track'), at + len - 0.28, { dur: 0.24 });
  },
};
