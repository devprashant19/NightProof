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
      barClass: 'bg-sky-400',
    },
    {
      label: '3. Proven Reachable / Escalated',
      value: reachableOrEscalated,
      pct: Number(reachablePct),
      note: `${reachablePct}% truly exploitable surface prioritized`,
      barClass: 'bg-amber-400',
    },
    {
      label: '4. Proof-Gated Draft PRs Ready (Wait Nodes)',
      value: draftPrsReady,
      pct: Math.max(draftPrsReady > 0 ? 6 : 0, (draftPrsReady / safeTotal) * 100),
      note: `${quarantinedCount} complex upgrades quarantined safely`,
      barClass: 'bg-emerald-400',
    },
  ];

  return (
    <section className="border border-slate-800 rounded-lg bg-[#0c1322] p-5">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-sm font-semibold text-slate-100">
          Alert-Fatigue Reduction Funnel
        </h2>
        <span className="font-mono text-xs text-emerald-400">
          {silencedPct}% NOISE SILENCED
        </span>
      </div>
      <div className="space-y-4">
        {bars.map((b) => (
          <div key={b.label} className="space-y-1.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between text-xs">
              <span className="font-medium text-slate-200">{b.label}</span>
              <span className="font-mono text-slate-400">
                {b.value} · {b.note}
              </span>
            </div>
            <div className="h-2.5 w-full rounded bg-slate-900 overflow-hidden border border-slate-800">
              <div
                className={`h-full ${b.barClass} transition-all duration-500`}
                style={{ width: `${Math.min(100, Math.max(b.value > 0 ? 3 : 0, b.pct))}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
