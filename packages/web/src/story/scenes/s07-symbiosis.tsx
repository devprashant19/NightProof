'use client';

import { fadeOut, glTo, revealIn } from '../engine/helpers';
import type { StoryScene } from '../engine/types';

const CHAPTERS = [
  {
    n: '01',
    title: 'Headless Tirion Worker',
    body: 'Future AGI Omega dispatches Sonar Tirion inside an ephemeral bubblewrap sandbox locked with .tirion/hooks.json (exit code 2 on test edits or secrets).',
    flow: ['Omega Supervisor', 'tirion --format result-json', 'Worktree Surgery'],
    snippet: `{
  "schema": "tirion.result/v1",
  "sessionId": "tir-night-84a2",
  "filesChanged": ["src/sanitizer.ts"],
  "testsLockedSha256": "verified"
}`,
  },
  {
    n: '02',
    title: 'Sonar Vortex & Quality Gate',
    body: 'Every patch passes SonarQube Cloud Vortex scanning plus remote GitHub Actions CI monitoring via tirion pr watch before leaving Stage 4.',
    flow: ['Patch Ready', 'SonarQube Vortex', 'OPR Receipt Signed'],
    snippet: `{
  "protocol": "opr/v1",
  "qualityGate": "OK",
  "newCoveragePct": 88.4,
  "openIssues": 0
}`,
  },
  {
    n: '03',
    title: 'Anti-Self-Grading Kernel',
    body: 'Omega defineHarness refuses any receipt whose issuer shares lineage with the coder model, chaining every promotion hash into memory/events.jsonl.',
    flow: ['Coder Receipt Rejected', 'Gatekeeper Lineage', 'decisions.jsonl'],
    snippet: `{
  "decision": "PROMOTE_DRAFT_PR",
  "issuer": "gatekeeper-groq",
  "prevChainHash": "8f29e04a...",
  "hashValid": true
}`,
  },
  {
    n: '04',
    title: '07:00 AM Wait Node Handover',
    body: 'You wake up to Draft PRs, an Honest Hall of Shame for quarantined breaking upgrades, interactive 4-panel telemetry SVG comic, and radio briefing.',
    flow: ['06h+ Run Log', 'Hall of Shame', '1-Click Sign-Off'],
    snippet: `{
  "shiftDuration": "6h 02m 38s",
  "totalEvents": 661,
  "draftPrsReady": 4,
  "autoMergesExecuted": 0
}`,
  },
];

function SymbiosisLayer() {
  return (
    <div className="fs">
      <div className="fs-top">
        <div>
          <p className="s-label">Sponsor Architecture</p>
          <h2 className="s-display s-m">Where Tirion meets Omega</h2>
        </div>
        <div className="fs-count" aria-hidden>
          <span className="fs-count-mask">
            {CHAPTERS.map((c) => (
              <span key={c.n} className="fs-n">
                {c.n}
              </span>
            ))}
          </span>
          <span className="s-code">/04</span>
        </div>
      </div>

      <div className="fs-frame">
        <div className="fs-line" aria-hidden>
          <div className="fs-line-fill" />
        </div>

        <div className="fs-block">
          {CHAPTERS.map((c) => (
            <div key={c.n} className="fs-sec">
              <div className="fs-head-wrap">
                <div className="grid gap-4">
                  <span className="s-label">Stage {c.n}</span>
                  <h3 className="s-display fs-title">{c.title}</h3>
                  <p className="s-body max-w-[34ch]">{c.body}</p>
                </div>
              </div>
              <span className="fs-node" aria-hidden />
              <div className="fs-vis-wrap">
                <div className="s-glass fs-mock">
                  <div className="fs-flow">
                    {c.flow.map((node, i) => (
                      <span key={node} className={i === c.flow.length - 1 ? 'is-claim' : ''}>
                        <code>{node}</code>
                      </span>
                    ))}
                  </div>
                  <pre className="fs-json">
                    <code>{c.snippet}</code>
                  </pre>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export const symbiosisScene: StoryScene = {
  id: 'symbiosis',
  title: 'Tirion + Omega Symbiosis',
  length: 2.6,
  rests: [0.2, 0.45, 0.7, 0.9],
  Layer: SymbiosisLayer,
  build: ({ tl, at, len, q, gl }) => {
    glTo(tl, gl, { particles: 0.25, scatter: 0.7, camZ: 7.8, bloom: 0.42 }, at, 0.4, 'power1.inOut');
    revealIn(tl, q('.fs-top'), at + 0.04, { dur: 0.3 });

    const block = q('.fs-block')[0];
    const lineFill = q('.fs-line-fill')[0];
    const nums = q('.fs-n');

    if (block) {
      tl.fromTo(block, { yPercent: 0 }, { yPercent: -75, duration: len - 0.55, ease: 'none' }, at + 0.15);
    }
    if (lineFill) {
      tl.fromTo(lineFill, { scaleY: 0.1 }, { scaleY: 1, duration: len - 0.55, ease: 'none' }, at + 0.15);
    }
    nums.forEach((n, idx) => {
      const start = at + idx * ((len - 0.55) / CHAPTERS.length);
      tl.to(n, { autoAlpha: 1, duration: 0.1 }, start);
      if (idx > 0) tl.to(nums[idx - 1]!, { autoAlpha: 0, duration: 0.1 }, start);
    });

    fadeOut(tl, q('.fs'), at + len - 0.28, { dur: 0.25 });
  },
};
