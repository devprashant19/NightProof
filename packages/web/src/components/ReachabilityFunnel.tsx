import { ScoreRing, Spotlight } from '@/components/fx';

export function ReachabilityFunnel({
  totalAlerts,
  unreachableSilenced,
  reachableOrEscalated,
  draftPrsReady,
  quarantinedCount,
}: {
  totalAlerts: number;
  unreachableSilenced: number;
  reachableOrEscalated: number;
  draftPrsReady: number;
  quarantinedCount: number;
}) {
  const safeTotal = Math.max(totalAlerts, 1);
  const silencedPct = ((unreachableSilenced / safeTotal) * 100).toFixed(1);
  const reachablePct = ((reachableOrEscalated / safeTotal) * 100).toFixed(1);

  const bars = [
    {
      label: '1. Live OSV.dev + GHSA Advisories',
      value: totalAlerts,
      pct: 100,
      note: 'Raw CVE backlog across repositories',
      barClass: 'bg-slate-500',
    },
    {
      label: '2. Mathematically Silenced (CycloneDX VEX 1.6)',
      value: unreachableSilenced,
      pct: Number(silencedPct),
      note: `${silencedPct}% alert noise eliminated without touching code`,
      barClass: 'bg-[#38bdf8]',
    },
    {
      label: '3. Proven Reachable / Escalated',
      value: reachableOrEscalated,
      pct: Number(reachablePct),
      note: `${reachablePct}% truly exploitable surface prioritized`,
      barClass: 'bg-[#7dd3fc]',
    },
    {
      label: '4. Proof-Gated Draft PRs Ready (Wait Nodes)',
      value: draftPrsReady,
      pct: Math.max(draftPrsReady > 0 ? 6 : 0, (draftPrsReady / safeTotal) * 100),
      note: `${quarantinedCount} complex upgrades quarantined safely`,
      barClass: 'bg-[#34f5a5]',
    },
  ];

  return (
    <Spotlight className="glass p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
        <div>
          <h2 className="text-sm font-semibold text-[#eef6ff]">
            Alert-Fatigue Reduction Funnel
          </h2>
          <p className="mt-1 font-mono text-xs text-[#34f5a5]">
            {silencedPct}% NOISE SILENCED
          </p>
        </div>
        <ScoreRing value={Number(silencedPct)} size={82} stroke={8} label="SILENCED" tone="emerald" />
      </div>
      <div className="space-y-4">
        {bars.map((b) => (
          <div key={b.label} className="space-y-1.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs">
              <span className="font-medium text-[#eef6ff]">{b.label}</span>
              <span className="font-mono text-[#a9c0dc]">
                {b.value} · {b.note}
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-[#04070f] overflow-hidden border border-[rgba(125,211,252,0.16)]">
              <div
                className={`h-full ${b.barClass} transition-all duration-500`}
                style={{ width: `${Math.min(100, Math.max(b.value > 0 ? 3 : 0, b.pct))}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </Spotlight>
  );
}
