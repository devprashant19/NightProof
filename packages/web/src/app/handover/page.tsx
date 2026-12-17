'use client';

import { useEffect, useState } from 'react';
import { CheckCircle, SpeakerHigh, WarningOctagon } from '@phosphor-icons/react';
import { API_BASE, fetchApi } from '@/lib/api';
import { EmptyBanner, ErrorBanner, PageHeader, TelemetrySkeleton } from '@/components/PageState';
import { ReachabilityFunnel } from '@/components/ReachabilityFunnel';

interface HandoverPayload {
  generatedAt: string;
  funnel: {
    totalAlerts: number;
    unreachableSilenced: number;
    reachableOrEscalated: number;
    draftPrsReady: number;
    quarantinedCount: number;
  };
  greenPrs: Array<{
    jobId: string;
    repo: string;
    cveId: string;
    packageName: string;
    cvss: number;
    prUrl: string | null;
    branchName: string | null;
    receiptIds: string[];
    approvalStatus: string;
  }>;
  hallOfShame: Array<{
    jobId: string;
    repo: string;
    cveId: string;
    packageName: string;
    reason: string;
    vortexFindings: number;
    updatedAt: string;
  }>;
  briefingScript: string;
  comicUrl: string;
  audioUrl: string;
}

export default function HandoverPage() {
  const [data, setData] = useState<HandoverPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchApi<HandoverPayload>('/api/handover')
      .then(setData)
      .catch((err: Error) => setError(err.message));
  }, []);

  return (
    <div>
      <PageHeader
        eyebrow="07:00 AM Night Watch"
        title="Morning Engineering Handover"
        subtitle="Radical honesty summary: silenced VEX alerts, proof-gated Draft PRs, Honest Hall of Shame quarantines, 45-second audio briefing, and live telemetry comic."
      />

      {error ? <ErrorBanner message={error} /> : null}
      {!data && !error ? <TelemetrySkeleton /> : null}

      {data ? (
        <div className="mt-6 space-y-8">
          <ReachabilityFunnel
            totalAlerts={data.funnel.totalAlerts}
            unreachableSilenced={data.funnel.unreachableSilenced}
            reachableOrEscalated={data.funnel.reachableOrEscalated}
            draftPrsReady={data.funnel.draftPrsReady}
            quarantinedCount={data.funnel.quarantinedCount}
          />

          <section className="border border-slate-800 rounded-lg bg-[#0c1322] p-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-800/80">
              <div className="flex items-center gap-2.5">
                <SpeakerHigh size={20} className="text-emerald-400" />
                <h2 className="text-sm font-semibold text-slate-100">
                  45-Second Radio Voice Briefing
                </h2>
              </div>
              <audio
                controls
                preload="none"
                src={data.audioUrl.startsWith('/snapshot/') ? data.audioUrl : `${API_BASE}${data.audioUrl}`}
                className="w-full lg:w-96 h-9"
              />
            </div>
            <p className="mt-4 text-sm text-slate-300 leading-relaxed max-w-[85ch]">
              {data.briefingScript}
            </p>
          </section>

          <section className="border border-slate-800 rounded-lg bg-[#0c1322] p-4">
            <h2 className="text-xs font-mono uppercase tracking-wider text-slate-400 mb-3">
              Data-Driven 4-Panel Shift Comic Strip
            </h2>
            <img
              src={data.comicUrl.startsWith('/snapshot/') ? data.comicUrl : `${API_BASE}${data.comicUrl}`}
              alt="NightProof 4-panel overnight telemetry summary"
              className="w-full h-auto rounded border border-slate-800/80"
            />
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="border border-slate-800 rounded-lg bg-[#0c1322] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-800/80 flex items-center gap-2">
                <CheckCircle size={18} className="text-emerald-400" />
                <h2 className="text-sm font-semibold text-slate-100">
                  Verified Draft PRs ({data.greenPrs.length})
                </h2>
              </div>
              {data.greenPrs.length === 0 ? (
                <div className="p-5">
                  <EmptyBanner title="No verified Draft PRs parked yet" command="npm run shift:run" />
                </div>
              ) : (
                <div className="divide-y divide-slate-800/70">
                  {data.greenPrs.map((pr) => (
                    <div key={pr.jobId} className="p-4 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs text-emerald-400">{pr.cveId}</span>
                        <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
                          {pr.approvalStatus.toUpperCase()}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-slate-100">
                        {pr.repo} · <span className="font-mono">{pr.packageName}</span> (CVSS {pr.cvss})
                      </p>
                      <p className="font-mono text-xs text-slate-400">
                        Receipts: {pr.receiptIds.join(', ') || 'pending'}
                      </p>
                      {pr.prUrl ? (
                        <a
                          href={pr.prUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-block text-xs font-mono text-emerald-400 hover:underline"
                        >
                          {pr.prUrl}
                        </a>
                      ) : (
                        <p className="font-mono text-xs text-slate-500">
                          Local worktree branch: {pr.branchName ?? 'ready'}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="border border-slate-800 rounded-lg bg-[#0c1322] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-800/80 flex items-center gap-2">
                <WarningOctagon size={18} className="text-amber-400" />
                <h2 className="text-sm font-semibold text-slate-100">
                  Honest Hall of Shame ({data.hallOfShame.length})
                </h2>
              </div>
              {data.hallOfShame.length === 0 ? (
                <p className="p-5 text-sm text-slate-400">
                  Zero quarantined jobs in the current shift. Blocked Vortex findings and failed migrations appear here automatically.
                </p>
              ) : (
                <div className="divide-y divide-slate-800/70">
                  {data.hallOfShame.map((q) => (
                    <div key={q.jobId} className="p-4 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs text-amber-400">{q.cveId}</span>
                        <span className="font-mono text-[11px] text-rose-400">
                          QUARANTINED
                        </span>
                      </div>
                      <p className="text-sm font-medium text-slate-100">
                        {q.repo} · <span className="font-mono">{q.packageName}</span>
                      </p>
                      <p className="text-xs text-slate-400 leading-relaxed">{q.reason}</p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      ) : null}
    </div>
  );
}
