'use client';

import { useEffect, useState } from 'react';
import { fetchApi, shortHash } from '@/lib/api';
import { EmptyBanner, ErrorBanner, PageHeader, TelemetrySkeleton } from '@/components/PageState';
import { WorktreeDiffPanel } from '@/components/WorktreeDiffPanel';
import { ScoreRing, Spotlight } from '@/components/fx';

interface SurgeryPayload {
  jobs: Array<{
    job_id: string;
    repo: string;
    cve_id: string;
    package: string;
    stage: string;
    tirion_session_id: string | null;
    repro_hash: string | null;
    branch_name: string | null;
  }>;
  vortexAudits: Array<{
    audit_id: string;
    job_id: string;
    phase: string;
    rule_key: string;
    severity: string;
    file_path: string;
    duration_ms: number;
  }>;
  forgedTools: Array<{
    tool_id: string;
    name: string;
    status: string;
    empowerment_score: number;
    test_passed: number;
  }>;
  replayDiffs: Array<{
    diff_id: string;
    job_id: string;
    attempt_1_findings: number;
    attempt_2_findings: number;
    severity_delta: string;
  }>;
}

export default function SurgeryPage() {
  const [data, setData] = useState<SurgeryPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchApi<SurgeryPayload>('/api/surgery')
      .then(setData)
      .catch((err: Error) => setError(err.message));
  }, []);

  return (
    <div>
      <PageHeader
        eyebrow="Worktrees + Sonar Vortex"
        title="Tirion Surgery Workbench"
        subtitle="Isolated git worktree PoR assertion locks (SHA-256), headless Tirion --resume session IDs, 3-phase Vortex audits, RuntimeToolForge codemods, and Replay Severity Diffs."
      />

      {error ? <ErrorBanner message={error} /> : null}
      {!data && !error ? <TelemetrySkeleton /> : null}

      {data ? (
        <div className="mt-8 space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-8">
              <WorktreeDiffPanel />
            </div>
            <Spotlight className="lg:col-span-4 glass overflow-hidden">
              <img
                src="/visuals/tirion-omega-symbiote.jpg"
                alt="Dual orbital rings bridged by a cyan and emerald optical verification beam"
                className="w-full h-44 object-cover"
              />
              <div className="p-5 flex items-center justify-between gap-4">
                <div>
                  <p className="font-mono text-xs text-[#38bdf8]">TEST LOCK INVARIANT</p>
                  <p className="mt-1 text-xs text-[#a9c0dc]">
                    {data.jobs.length} isolated worktrees locked via SHA-256
                  </p>
                </div>
                <ScoreRing value={100} size={70} stroke={7} label="LOCKED" tone="cyan" />
              </div>
            </Spotlight>
          </div>
          {data.jobs.length === 0 ? (
            <EmptyBanner title="No reachable CVE surgery jobs recorded yet" command="npm run shift:run" />
          ) : (
            <section className="border border-slate-800 rounded-lg bg-[#0c1322] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-800/80">
                <h2 className="text-sm font-semibold text-slate-100">
                  Red-to-Green Worktree Sessions ({data.jobs.length})
                </h2>
              </div>
              <div className="divide-y divide-slate-800/70">
                {data.jobs.map((j) => (
                  <div key={j.job_id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-2 text-xs">
                    <div>
                      <p className="font-medium text-slate-100">
                        <span className="font-mono text-emerald-300">{j.cve_id}</span> · {j.repo} ({j.package})
                      </p>
                      <p className="mt-1 font-mono text-slate-400">
                        PoR SHA-256: {shortHash(j.repro_hash, 16)} · Tirion Session: {j.tirion_session_id ?? 'pending'}
                      </p>
                    </div>
                    <span className="font-mono px-2.5 py-1 rounded bg-slate-900 border border-slate-700 text-emerald-300 self-start">
                      {j.stage}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="border border-slate-800 rounded-lg bg-[#0c1322] p-5">
              <h2 className="text-sm font-semibold text-slate-100 mb-3">
                Sonar Vortex Guide / Verify / Solve Log ({data.vortexAudits.length})
              </h2>
              {data.vortexAudits.length === 0 ? (
                <p className="text-xs text-slate-400">No Vortex audit entries yet.</p>
              ) : (
                <div className="divide-y divide-slate-800/70 max-h-80 overflow-y-auto">
                  {data.vortexAudits.map((v) => (
                    <div key={v.audit_id} className="py-2.5 flex items-center justify-between text-xs font-mono">
                      <div>
                        <span className="uppercase text-emerald-400">[{v.phase}]</span>{' '}
                        <span className="text-slate-200">{v.rule_key}</span>{' '}
                        <span className="text-slate-500">({v.file_path})</span>
                      </div>
                      <span className="text-slate-400">{v.duration_ms}ms</span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="border border-slate-800 rounded-lg bg-[#0c1322] p-5">
              <h2 className="text-sm font-semibold text-slate-100 mb-3">
                RuntimeToolForge Codemods ({data.forgedTools.length})
              </h2>
              {data.forgedTools.length === 0 ? (
                <p className="text-xs text-slate-400">
                  Synthesized AST codemod tools appear here when breaking upgrades trigger fallback synthesis.
                </p>
              ) : (
                <div className="divide-y divide-slate-800/70">
                  {data.forgedTools.map((t) => (
                    <div key={t.tool_id} className="py-2.5 flex items-center justify-between text-xs font-mono">
                      <span className="text-slate-200">{t.name}</span>
                      <span className="text-emerald-300">
                        {t.status} (score {t.empowerment_score})
                      </span>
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
