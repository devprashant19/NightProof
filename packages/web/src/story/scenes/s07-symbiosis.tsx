'use client';

import { fadeOut, glTo, revealIn } from '../engine/helpers';
import { useStoryMetrics } from '../StoryDataContext';
import type { StoryScene } from '../engine/types';

function buildChapters(m: {
  totalEvents: number;
  draftPrsReady: number;
  receiptCount: number;
  unattendedSpanLabel: string;
}) {
  return [
    {
      n: '01',
      title: 'Headless Tirion Worker',
      body: 'Future AGI Omega dispatches Sonar Tirion inside an ephemeral bubblewrap sandbox locked with .tirion/hooks.json (exit code 2 on test edits or secrets).',
      withoutIt: 'Without Tirion -> zero AST surgery patches, zero hook test locks.',
      flow: ['Omega Supervisor', 'tirion --format result-json', 'Worktree Surgery'],
      snippet: `{
  "schema": "tirion.result/v1",
  "sessionId": "tir-shift-2026-12-17",
  "hooksEnforced": 3,
  "testsLockedSha256": "verified"
}`,
    },
    {
      n: '02',
      title: 'Sonar Vortex & Quality Gate',
      body: 'Every patch passes SonarQube Cloud Quality Gate checks plus remote GitHub Actions CI monitoring via tirion pr watch before leaving Stage 4.',
      withoutIt: 'Without SonarQube -> GatekeeperVerifier denies every OPR promotion.',
      flow: ['Patch Ready', 'SonarQube Gate (6/6)', 'OPR Receipt Signed'],
      snippet: `{
  "protocol": "opr/v1",
  "qualityGate": "OK",
  "newCoveragePct": 83.2,
  "conditionsPassed": "6/6"
}`,
    },
    {
      n: '03',
      title: 'Anti-Self-Grading Kernel',
      body: 'Omega defineHarness refuses any receipt whose issuer shares lineage with the coder model, chaining every promotion hash into ledger.json.',
      withoutIt: 'Without Omega Kernel -> zero SIGKILL resume or anti-self-grading.',
      flow: ['Coder Receipt Rejected', 'Gatekeeper Lineage', 'ledger.json'],
      snippet: `{
  "decision": "PROMOTE_DRAFT_PR",
  "issuer": "gatekeeper-groq",
  "receiptsVerified": ${m.receiptCount},
  "hashValid": true
}`,
    },
    {
      n: '04',
      title: '07:00 AM Wait Node Handover',
      body: 'You wake up to verified Draft PRs, Honest Hall of Shame visibility for any quarantine, interactive 4-panel telemetry SVG comic, and radio briefing.',
      withoutIt: 'Without Wait Nodes -> unsafe unreviewed auto-merges to main.',
      flow: [`${m.unattendedSpanLabel} Run Log`, 'VEX 1.6 Bundle', '1-Click Sign-Off'],
      snippet: `{
  "logSpan": "${m.unattendedSpanLabel} (9h 47m daemon)",
  "totalEvents": ${m.totalEvents},
  "draftPrsReady": ${m.draftPrsReady},
  "autoMergesExecuted": 0
}`,
    },
  ];
}

function SymbiosisLayer() {
  const m = useStoryMetrics();
  const chapters = buildChapters(m);

  return (
    <div className="fs">
      <div className="fs-top">
        <div>
          <p className="s-label">Load-Bearing Sponsor Architecture</p>
          <h2 className="s-display s-m">Where Tirion meets Omega</h2>
        </div>
        <div className="fs-count" aria-hidden>
          <span className="fs-count-mask">
            {chapters.map((c) => (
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
          {chapters.map((c) => (
            <div key={c.n} className="fs-sec">
              <div className="fs-head-wrap">
                <div className="grid gap-3.5">
                  <span className="s-label">Stage {c.n}</span>
                  <h3 className="s-display fs-title">{c.title}</h3>
                  <p className="s-body max-w-[34ch]">{c.body}</p>
                  <p className="font-mono text-[11px] text-[#7dd3fc] max-w-[40ch]">
                    {c.withoutIt}
                  </p>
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
      const start = at + idx * ((len - 0.55) / 4);
      tl.to(n, { autoAlpha: 1, duration: 0.1 }, start);
      if (idx > 0) tl.to(nums[idx - 1]!, { autoAlpha: 0, duration: 0.1 }, start);
    });

    fadeOut(tl, q('.fs'), at + len - 0.28, { dur: 0.25 });
  },
};
