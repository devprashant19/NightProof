'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckCircle, SpeakerHigh, WarningOctagon } from '@phosphor-icons/react';
import { API_BASE, fetchApi } from '@/lib/api';
import { EmptyBanner, ErrorBanner, PageHeader, TelemetrySkeleton } from '@/components/PageState';
import { ReachabilityFunnel } from '@/components/ReachabilityFunnel';
import { AudioVisualizer, Spotlight } from '@/components/fx';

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
  const [playing, setPlaying] = useState(false);
  const [expandedPr, setExpandedPr] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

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

          <Spotlight className="glass p-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[rgba(125,211,252,0.14)]">
              <div className="flex items-center gap-3">
                <SpeakerHigh size={20} className="text-[#38bdf8]" />
                <h2 className="text-sm font-semibold text-[#eef6ff]">
                  45-Second Radio Voice Briefing
                </h2>
              </div>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <AudioVisualizer audioRef={audioRef} active={playing} />
                <audio
                  ref={audioRef}
                  controls
                  preload="none"
                  crossOrigin="anonymous"
                  onPlay={() => setPlaying(true)}
                  onPause={() => setPlaying(false)}
                  onEnded={() => setPlaying(false)}
                  src={data.audioUrl.startsWith('/snapshot/') ? data.audioUrl : `${API_BASE}${data.audioUrl}`}
                  className="w-full lg:w-80 h-9"
                />
              </div>
            </div>
            <p className="mt-4 text-sm text-[#a9c0dc] leading-relaxed max-w-[85ch]">
              {data.briefingScript}
            </p>
          </Spotlight>

          <Spotlight className="glass p-4">
            <h2 className="text-xs font-mono uppercase tracking-wider text-[#38bdf8] mb-3">
              Data-Driven 4-Panel Shift Comic Strip
            </h2>
            <img
              src={data.comicUrl.startsWith('/snapshot/') ? data.comicUrl : `${API_BASE}${data.comicUrl}`}
              alt="NightProof 4-panel overnight telemetry summary"
              className="w-full h-auto rounded-xl border border-[rgba(125,211,252,0.14)]"
            />
          </Spotlight>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Spotlight className="glass overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[rgba(125,211,252,0.14)] flex items-center gap-2">
                <CheckCircle size={18} className="text-[#34f5a5]" />
                <h2 className="text-sm font-semibold text-[#eef6ff]">
                  Verified Draft PRs ({data.greenPrs.length})
                </h2>
              </div>
              {data.greenPrs.length === 0 ? (
                <div className="p-5">
                  <EmptyBanner title="No verified Draft PRs parked yet" command="npm run shift:run" />
                </div>
              ) : (
                <div className="divide-y divide-[rgba(125,211,252,0.1)]">
                  {data.greenPrs.map((pr) => {
                    const isOpen = expandedPr === pr.jobId;
                    return (
                      <div key={pr.jobId} className="p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs text-[#34f5a5]">{pr.cveId}</span>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[11px] px-2 py-0.5 rounded-full bg-[rgba(52,245,165,0.14)] text-[#6ee7b7] border border-[rgba(52,245,165,0.32)]">
                              {pr.approvalStatus.toUpperCase()}
                            </span>
                            <button
                              type="button"
                              onClick={() => setExpandedPr(isOpen ? null : pr.jobId)}
                              className="font-mono text-[11px] px-2.5 py-0.5 rounded-full border border-[rgba(56,189,248,0.35)] text-[#7dd3fc] hover:text-white"
                            >
                              {isOpen ? 'Hide Impact' : 'Show Changes'}
                            </button>
                          </div>
                        </div>
                        <p className="text-sm font-medium text-[#eef6ff]">
                          {pr.repo} · <span className="font-mono">{pr.packageName}</span> (CVSS {pr.cvss})
                        </p>
                        <p className="font-mono text-xs text-[#a9c0dc]">
                          Receipts: {pr.receiptIds.join(', ') || 'pending'}
                        </p>
                        {pr.prUrl ? (
                          <a
                            href={pr.prUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-block text-xs font-mono text-[#38bdf8] hover:underline"
                          >
                            {pr.prUrl}
                          </a>
                        ) : (
                          <p className="font-mono text-xs text-[#6f88a8]">
                            Local worktree branch: {pr.branchName ?? 'ready'}
                          </p>
                        )}
                        {isOpen ? (
                          <pre className="p-3 rounded-lg bg-[#04070f] border border-[rgba(125,211,252,0.16)] font-mono text-[11px] text-[#bae6fd] overflow-x-auto">
{`job: ${pr.jobId}
branch: ${pr.branchName ?? 'nightproof/patch'}
package upgraded: ${pr.packageName} (CVSS ${pr.cvss} mitigated)
verified receipts: ${pr.receiptIds.join(' + ')}
human gate: ${pr.approvalStatus}`}
                          </pre>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </Spotlight>

            <Spotlight className="glass overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[rgba(125,211,252,0.14)] flex items-center gap-2">
                <WarningOctagon size={18} className="text-[#fb5678]" />
                <h2 className="text-sm font-semibold text-[#eef6ff]">
                  Honest Hall of Shame ({data.hallOfShame.length})
                </h2>
              </div>
              {data.hallOfShame.length === 0 ? (
                <p className="p-5 text-sm text-[#a9c0dc]">
                  Zero quarantined jobs in the current shift. Blocked Vortex findings and failed migrations appear here automatically.
                </p>
              ) : (
                <div className="divide-y divide-[rgba(125,211,252,0.1)]">
                  {data.hallOfShame.map((q) => (
                    <div key={q.jobId} className="p-4 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs text-[#fb5678]">{q.cveId}</span>
                        <span className="font-mono text-[11px] text-[#fb5678]">QUARANTINED</span>
                      </div>
                      <p className="text-sm font-medium text-[#eef6ff]">
                        {q.repo} · <span className="font-mono">{q.packageName}</span>
                      </p>
                      <p className="text-xs text-[#a9c0dc] leading-relaxed">{q.reason}</p>
                    </div>
                  ))}
                </div>
              )}
            </Spotlight>
          </div>
        </div>
      ) : null}
    </div>
  );
}
