'use client';

import { useEffect, useState } from 'react';
import { fetchApi, formatUsd } from '@/lib/api';
import { CountUp, Spotlight } from '@/components/fx';

export interface BenchmarkPayload {
  noiseReductionPct: number;
  zeroRepeatRecoveryPct: number;
  costPerVerifiedPrUsd: number;
  avgPrReadinessScore: number;
  gateVerifiedRatePct: number;
  tokenSavingsPct: number;
  ledgerValid: boolean;
}

export function BenchmarkScorecard({
  initialCard = null,
}: {
  initialCard?: BenchmarkPayload | null;
}) {
  const [card, setCard] = useState<BenchmarkPayload | null>(initialCard);

  useEffect(() => {
    if (initialCard) return;
    fetchApi<BenchmarkPayload>('/api/benchmark')
      .then(setCard)
      .catch(() => null);
  }, [initialCard]);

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
    <Spotlight className="glass p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[rgba(125,211,252,0.14)]">
        <div>
          <h2 className="text-sm font-semibold text-[#eef6ff]">
            Live Benchmark Scorecard (Measured Telemetry)
          </h2>
          <p className="mt-1 text-xs text-[#a9c0dc]">
            Real-time efficiency, recovery determinism, and PR readiness KPIs derived directly from SQLite WAL and ledger verification.
          </p>
        </div>
        <span className="font-mono text-xs px-3 py-1 rounded-full bg-[rgba(52,245,165,0.12)] border border-[rgba(52,245,165,0.32)] text-[#6ee7b7] self-start">
          {card.ledgerValid ? 'MERKLE CHAIN VERIFIED' : 'LEDGER PENDING'}
        </span>
      </div>

      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {items.map((item) => (
          <div
            key={item.label}
            className="p-3.5 rounded-xl border border-[rgba(125,211,252,0.14)] bg-[rgba(4,7,15,0.62)]"
          >
            <p className="font-mono text-[11px] text-[#a9c0dc]">{item.label}</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold text-[#34f5a5]">
              {item.value.endsWith('%') ? (
                <CountUp value={Number.parseFloat(item.value)} decimals={1} suffix="%" />
              ) : (
                item.value
              )}
            </p>
            <p className="mt-1 text-[11px] text-[#6f88a8]">{item.detail}</p>
          </div>
        ))}
      </div>
    </Spotlight>
  );
}
