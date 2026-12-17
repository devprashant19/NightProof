'use client';

interface RepoSummaryRow {
  repo: string;
  total: number;
  silenced: number;
  reachable?: number;
  patched: number;
}

export function SeverityBreakdownBar({
  byRepo,
  noiseReductionPct,
}: {
  byRepo: RepoSummaryRow[];
  noiseReductionPct: number;
}) {
  if (byRepo.length === 0) return null;

  return (
    <section className="border border-slate-800 rounded-lg bg-[#0c1322] p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-800/80">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">
            Target Repository Noise Reduction Breakdown
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Real advisory funnel per repository: unreachable transitive advisories are sealed as signed CycloneDX VEX 1.6 statements instead of triggering noisy patches.
          </p>
        </div>
        <span className="font-mono text-xs px-2.5 py-1 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 self-start">
          NOISE SILENCED: {noiseReductionPct.toFixed(1)}%
        </span>
      </div>

      <div className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        {byRepo.map((row) => {
          const silencedPct = row.total > 0 ? Math.round((row.silenced / row.total) * 100) : 0;
          return (
            <div key={row.repo} className="p-3.5 rounded border border-slate-800 bg-[#090d16]">
              <p className="font-mono text-xs font-medium text-slate-200 truncate" title={row.repo}>
                {row.repo}
              </p>
              <div className="mt-2 h-1.5 w-full rounded bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-400"
                  style={{ width: `${silencedPct}%` }}
                />
              </div>
              <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-slate-400">
                <span>{row.total} scanned</span>
                <span className="text-emerald-300">{row.silenced} VEX</span>
                <span className="text-slate-200">{row.patched} patched</span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
