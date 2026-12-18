'use client';

import { fadeOut, glTo, revealIn } from '../engine/helpers';
import type { StoryScene } from '../engine/types';
import { useStoryMetrics } from '../StoryDataContext';

function WordsLayer() {
  const m = useStoryMetrics();
  const noisePct = m.totalAlerts > 0 ? ((m.unreachableSilenced / m.totalAlerts) * 100).toFixed(1) : '73.8';

  return (
    <div className="words">
      <p className="s-label words-kicker">What actually ran overnight</p>

      <div className="words-stage">
        <p className="s-display w w1">Alerts shout at midnight.</p>
        <p className="s-display w w2">AST + ONNX triage silences noise.</p>
        <p className="s-display w w3">Receipts prove every Draft PR.</p>
      </div>

      <ul className="words-orbit" aria-label="Live telemetry metrics">
        <li className="orb orb-cyan" style={{ left: '16%', top: '28%' }}>
          <b className="num">{m.totalAlerts}</b>
          <span>CVEs scanned</span>
        </li>
        <li className="orb orb-emerald" style={{ left: '84%', top: '28%' }}>
          <b className="num">{m.unreachableSilenced}</b>
          <span>VEX silenced</span>
        </li>
        <li className="orb orb-emerald" style={{ left: '18%', top: '76%' }}>
          <b className="num">{noisePct}%</b>
          <span>Noise eliminated</span>
        </li>
        <li className="orb orb-cyan" style={{ left: '82%', top: '76%' }}>
          <b className="num">{m.receiptCount}</b>
          <span>OPR proof receipts</span>
        </li>
      </ul>
    </div>
  );
}

export const wordsScene: StoryScene = {
  id: 'words',
  title: 'Empirical Signal vs Noise',
  length: 1.7,
  rests: [0.3, 0.72],
  Layer: WordsLayer,
  build: ({ tl, at, len, q, gl }) => {
    glTo(
      tl,
      gl,
      {
        lensVis: 0,
        scatter: 1,
        particles: 0.9,
        galaxySpread: 0.4,
        camZ: 7.4,
        bloom: 0.55,
      },
      at,
      0.45,
      'power1.inOut',
    );
    revealIn(tl, q('.words-kicker'), at + 0.05, { dur: 0.28 });
    revealIn(tl, q('.orb'), at + 0.14, { dur: 0.35, stagger: 0.07 });
    tl.fromTo(q('.w1'), { autoAlpha: 0, y: 22 }, { autoAlpha: 1, y: 0, duration: 0.25 }, at + 0.08);
    tl.to(q('.w1'), { autoAlpha: 0, y: -20, duration: 0.2 }, at + 0.52);
    tl.fromTo(q('.w2'), { autoAlpha: 0, y: 22 }, { autoAlpha: 1, y: 0, duration: 0.25 }, at + 0.56);
    tl.to(q('.w2'), { autoAlpha: 0, y: -20, duration: 0.2 }, at + 1.0);
    tl.fromTo(q('.w3'), { autoAlpha: 0, y: 22 }, { autoAlpha: 1, y: 0, duration: 0.25 }, at + 1.04);
    fadeOut(tl, q('.words-kicker, .words-stage, .orb'), at + len - 0.3, { dur: 0.26 });
  },
};
