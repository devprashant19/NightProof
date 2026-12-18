'use client';

import { motion } from 'framer-motion';
import { Spotlight } from '@/components/fx';

export function AstCallGraphFlow({
  totalAlerts,
  silencedCount,
  reachableCount,
}: {
  totalAlerts: number;
  silencedCount: number;
  reachableCount: number;
}) {
  return (
    <Spotlight className="glass p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#38bdf8]">
            Static ts-morph Call-Graph Topology
          </p>
          <h2 className="text-base font-medium text-[#eef6ff] mt-1">
            Live Entrypoint-to-Symbol Reachability Filter ({totalAlerts} Advisories)
          </h2>
        </div>
        <div className="flex items-center gap-3 font-mono text-xs">
          <span className="px-2.5 py-1 rounded-full bg-[rgba(56,189,248,0.14)] text-[#7dd3fc] border border-[rgba(56,189,248,0.3)]">
            VEX SILENCED: {silencedCount}
          </span>
          <span className="px-2.5 py-1 rounded-full bg-[rgba(52,245,165,0.14)] text-[#6ee7b7] border border-[rgba(52,245,165,0.3)]">
            SURGERY QUEUE: {reachableCount}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        <div className="lg:col-span-7 rounded-2xl border border-[rgba(125,211,252,0.14)] bg-[#04070f]/80 p-4">
          <svg viewBox="0 0 640 220" className="w-full h-auto" role="img" aria-label="AST reachability filter graph">
            <defs>
              <linearGradient id="np-ast-live" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#38bdf8" />
                <stop offset="100%" stopColor="#34f5a5" />
              </linearGradient>
            </defs>

            {/* Dead VEX silenced branches */}
            <path d="M90 110 C190 110, 210 38, 330 38 L520 38" fill="none" stroke="rgba(125,211,252,0.2)" strokeWidth="2" strokeDasharray="5 5" />
            <path d="M90 110 C190 110, 210 182, 330 182 L520 182" fill="none" stroke="rgba(125,211,252,0.2)" strokeWidth="2" strokeDasharray="5 5" />

            {/* Live reachable emerald proof path */}
            <motion.path
              d="M90 110 C200 110, 240 110, 330 110 L520 110"
              fill="none"
              stroke="url(#np-ast-live)"
              strokeWidth="3.5"
              initial={{ pathLength: 0.25 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
            />

            {/* Optical VEX prism plane */}
            <rect x="296" y="18" width="14" height="184" rx="7" fill="rgba(56,189,248,0.16)" stroke="#38bdf8" strokeWidth="1.2" />

            {/* Nodes */}
            <g>
              <rect x="14" y="88" width="96" height="44" rx="10" fill="#0c1426" stroke="#38bdf8" strokeWidth="1.5" />
              <text x="62" y="108" textAnchor="middle" fill="#eef6ff" fontSize="11" fontFamily="monospace">ENTRYPOINT</text>
              <text x="62" y="123" textAnchor="middle" fill="#7dd3fc" fontSize="9" fontFamily="monospace">{totalAlerts} CVEs</text>
            </g>

            <g>
              <rect x="466" y="18" width="156" height="40" rx="10" fill="#080e1c" stroke="rgba(125,211,252,0.25)" />
              <text x="544" y="36" textAnchor="middle" fill="#a9c0dc" fontSize="10" fontFamily="monospace">UNREACHABLE ({silencedCount})</text>
              <text x="544" y="50" textAnchor="middle" fill="#6f88a8" fontSize="9" fontFamily="monospace">VEX 1.6 NOT AFFECTED</text>
            </g>

            <g>
              <rect x="466" y="88" width="156" height="44" rx="10" fill="rgba(16,185,129,0.12)" stroke="#34f5a5" strokeWidth="1.8" />
              <text x="544" y="107" textAnchor="middle" fill="#eef6ff" fontSize="10.5" fontFamily="monospace">REACHABLE ({reachableCount})</text>
              <text x="544" y="122" textAnchor="middle" fill="#34f5a5" fontSize="9" fontFamily="monospace">DISPATCH TO TIRION</text>
            </g>

            <g>
              <rect x="466" y="162" width="156" height="40" rx="10" fill="#080e1c" stroke="rgba(125,211,252,0.25)" />
              <text x="544" y="180" textAnchor="middle" fill="#a9c0dc" fontSize="10" fontFamily="monospace">STRICT ABSTENTION</text>
              <text x="544" y="194" textAnchor="middle" fill="#6f88a8" fontSize="9" fontFamily="monospace">eval() / dynamic require</text>
            </g>
          </svg>
        </div>

        <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-[rgba(125,211,252,0.18)] bg-[#04070f]">
          <img
            src="/visuals/ast-vex-pruning.jpg"
            alt="AST call-graph optical prism filtering dead CVE branches into a single verified remediation path"
            className="w-full h-auto object-cover"
          />
          <p className="px-4 py-2.5 font-mono text-[11px] text-[#7dd3fc] border-t border-[rgba(125,211,252,0.14)]">
            VEX OPTICAL PRISM · ZERO DEAD-CODE PR NOISE
          </p>
        </div>
      </div>
    </Spotlight>
  );
}

export function CalibrationCurveChart({
  bins,
}: {
  bins: Array<{ binLow: number; binHigh: number; count: number; meanPredicted: number; empiricalRate: number }>;
}) {
  if (bins.length === 0) return null;
  const w = 520;
  const h = 230;
  const pad = 34;

  const toX = (p: number) => pad + p * (w - pad * 2);
  const toY = (r: number) => h - pad - r * (h - pad * 2);

  const pts = bins.map((b) => ({
    x: toX(b.meanPredicted),
    y: toY(b.empiricalRate),
    count: b.count,
  }));
  const polyD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');

  return (
    <Spotlight className="glass p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#38bdf8]">
            2025-2026 Held-Out Reliability Diagram
          </p>
          <h2 className="text-base font-medium text-[#eef6ff] mt-1">
            Isotonic Probability Calibration vs Ideal Diagonal
          </h2>
        </div>
        <span className="font-mono text-xs text-[#34f5a5]">PERFECT FIT DASHED = Y=X</span>
      </div>

      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-auto max-h-64" role="img" aria-label="ONNX calibration reliability curve">
        {[0, 0.25, 0.5, 0.75, 1].map((g) => (
          <g key={g}>
            <line x1={pad} x2={w - pad} y1={toY(g)} y2={toY(g)} stroke="rgba(125,211,252,0.1)" />
            <text x={pad - 8} y={toY(g) + 3} textAnchor="end" fill="#6f88a8" fontSize="9" fontFamily="monospace">
              {g.toFixed(2)}
            </text>
          </g>
        ))}
        <line
          x1={toX(0)}
          y1={toY(0)}
          x2={toX(1)}
          y2={toY(1)}
          stroke="rgba(125,211,252,0.35)"
          strokeDasharray="4 4"
        />
        <path d={polyD} fill="none" stroke="#34f5a5" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        {pts.map((p, i) => (
          <circle key={i} cx={p.x} cy={p.y} r="4.5" fill="#38bdf8" stroke="#04070f" strokeWidth="1.5" />
        ))}
      </svg>
    </Spotlight>
  );
}

export function OtelWaterfallChart({
  stageLatencies,
}: {
  stageLatencies: Array<{ stage: string; count: number; p50Ms: number; p95Ms: number; maxMs: number }>;
}) {
  if (stageLatencies.length === 0) return null;
  const maxVal = Math.max(1, ...stageLatencies.map((s) => s.maxMs));

  return (
    <Spotlight className="glass p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#38bdf8]">
            W3C OTLP Latency Waterfall
          </p>
          <h2 className="text-base font-medium text-[#eef6ff] mt-1">
            Stage p50 vs p95 vs Max Span Distribution
          </h2>
        </div>
        <div className="flex items-center gap-3 font-mono text-[11px] text-[#a9c0dc]">
          <span className="inline-flex items-center gap-1.5">
            <i className="w-2.5 h-2.5 rounded-full bg-[#34f5a5] inline-block" /> p50
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i className="w-2.5 h-2.5 rounded-full bg-[#38bdf8] inline-block" /> p95
          </span>
          <span className="inline-flex items-center gap-1.5">
            <i className="w-2.5 h-2.5 rounded-full bg-[#1d6fa5] inline-block" /> Max
          </span>
        </div>
      </div>

      <div className="space-y-4">
        {stageLatencies.map((s) => {
          const p50W = Math.max(3, (s.p50Ms / maxVal) * 100);
          const p95W = Math.max(5, (s.p95Ms / maxVal) * 100);
          const maxW = Math.max(7, (s.maxMs / maxVal) * 100);
          return (
            <div key={s.stage} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-[#eef6ff]">{s.stage}</span>
                <span className="text-[#7dd3fc]">
                  {s.count} spans · p50 {s.p50Ms}ms · p95 {s.p95Ms}ms · max {s.maxMs}ms
                </span>
              </div>
              <div className="relative h-4 rounded-full bg-[#04070f] border border-[rgba(125,211,252,0.14)] overflow-hidden">
                <div className="absolute inset-y-0 left-0 bg-[#1d6fa5]/45" style={{ width: `${maxW}%` }} />
                <div className="absolute inset-y-0 left-0 bg-[#38bdf8]/65" style={{ width: `${p95W}%` }} />
                <div className="absolute inset-y-0 left-0 bg-[#34f5a5]" style={{ width: `${p50W}%` }} />
              </div>
            </div>
          );
        })}
      </div>
    </Spotlight>
  );
}

export function ShiftContinuityChart({
  crashes,
  recovered,
  status,
}: {
  crashes: number;
  recovered: number;
  status: string;
}) {
  return (
    <Spotlight className="glass p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#38bdf8]">
            6+ Hour Pull-the-Plug Checkpoint Curve
          </p>
          <h2 className="text-base font-medium text-[#eef6ff] mt-1">
            SQLite WAL Atomic Recovery Sawtooth ({status.toUpperCase()})
          </h2>
        </div>
        <span className="font-mono text-xs px-3 py-1 rounded-full bg-[rgba(52,245,165,0.14)] text-[#6ee7b7] border border-[rgba(52,245,165,0.3)] whitespace-nowrap self-start">
          CRASHES {crashes} · CLEAN RECOVERIES {recovered} · REPEATS 0
        </span>
      </div>

      <div className="rounded-2xl border border-[rgba(125,211,252,0.14)] bg-[#04070f]/80 p-4">
        <svg viewBox="0 0 640 160" className="w-full h-auto" role="img" aria-label="SIGKILL checkpoint recovery pulse graph">
          <line x1="20" y1="130" x2="620" y2="130" stroke="rgba(125,211,252,0.16)" />
          <path
            d="M24 120 L140 105 L230 92 L246 128 L254 92 L390 66 L510 42 L616 24"
            fill="none"
            stroke="#34f5a5"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {/* SIGKILL strike */}
          <line x1="246" y1="22" x2="246" y2="134" stroke="#fb5678" strokeDasharray="3 3" strokeWidth="1.5" />
          <circle cx="246" cy="92" r="5" fill="#fb5678" />
          <text x="256" y="34" fill="#fb5678" fontSize="10" fontFamily="monospace">
            kill -9 mid-Stage-3 (WAL intact)
          </text>
          <text x="256" y="148" fill="#7dd3fc" fontSize="9.5" fontFamily="monospace">
            {'tirion --resume + worktree prune -> 0 repeated stages'}
          </text>
        </svg>
      </div>
    </Spotlight>
  );
}
