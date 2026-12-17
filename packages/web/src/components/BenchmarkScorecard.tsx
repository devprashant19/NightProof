'use client';

import { useEffect, useState } from 'react';
import { fetchApi, formatUsd } from '@/lib/api';

interface BenchmarkPayload {
  noiseReductionPct: number;
  zeroRepeatRecoveryPct: number;
  costPerVerifiedPrUsd: number;
  avgPrReadinessScore: number;
  gateVerifiedRatePct: number;
  tokenSavingsPct: number;
  ledgerValid: boolean;
}

export function BenchmarkScorecard() {
  const [card, setCard] = useState<BenchmarkPayload | null>(null);

  useEffect(() => {
    fetchApi<BenchmarkPayload>('/api/benchmark')
      .then(setCard)
      .catch(() => null);
  }, []);

  if (!card) return null;

  const items = [
    {
      label: 'AST NOISE SILENCED',
      value: `${card.noiseReductionPct.toFixed(1)}%`,
      detail: 'Unreachable CVEs proved via VEX 1.6',
    },
    {
      label: 'CRASH ZERO-REPEAT',
      value: `${card.zeroRepeatRecoveryPct.toFixed(1)}%`,
      detail: 'Resumed without repeating Stage 1',
    },
    {
      label: 'PR READINESS SCORE',
      value: `${card.avgPrReadinessScore.toFixed(0)}/100`,
      detail: 'PoR + Receipts + Draft PR average',
    },
    {
      label: 'COST / VERIFIED PR',
      value: formatUsd(card.costPerVerifiedPrUsd),
      detail: `${card.tokenSavingsPct.toFixed(1)}% input tokens pruned`,
    },
  ] as const;

  return (
    <section className="border border-slate-800/90 rounded-lg bg-[#0c1322] p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-800/80">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">
            Live Benchmark Scorecard (Measured Telemetry)
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Real-time efficiency, recovery determinism, and PR readiness KPIs derived directly from SQLite WAL and ledger verification.
          </p>
        </div>
        <span className="font-mono text-xs px-2.5 py-1 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 self-start">
          {card.ledgerValid ? 'MERKLE CHAIN VERIFIED' : 'LEDGER PENDING'}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {items.map((item) => (
          <div key={item.label} className="p-3.5 rounded border border-slate-800 bg-[#090d16]">
            <p className="font-mono text-[11px] text-slate-400">{item.label}</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold text-emerald-400">
              {item.value}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">{item.detail}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
