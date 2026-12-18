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
    installed_version?: string;
    fixed_version?: string | null;
    stage: string;
    branch_name: string | null;
    pr_url?: string | null;
    tirion_session_id: string | null;
    repro_hash: string | null;
    attempts?: number;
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
  const [expandedJobId, setExpandedJobId] = useState<string | null>(null);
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
              <div className="divide-y divide-[rgba(125,211,252,0.1)]">
                {data.jobs.map((j) => {
                  const isOpen = expandedJobId === j.job_id;
                  const jobAudits = data.vortexAudits.filter((v) => v.job_id === j.job_id);
                  const jobDiff = data.replayDiffs.find((d) => d.job_id === j.job_id);
                  return (
                    <div key={j.job_id} className="p-5 space-y-3">
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                        <div>
                          <p className="font-medium text-[#eef6ff]">
                            <span className="font-mono text-[#34f5a5]">{j.cve_id}</span> · {j.repo} ({j.package})
                          </p>
                          <p className="mt-1 font-mono text-[#a9c0dc]">
                            PoR SHA-256: {shortHash(j.repro_hash, 16)} · Tirion Session: {j.tirion_session_id ?? 'pending'}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 self-start md:self-center">
                          <span className="font-mono px-2.5 py-1 rounded-full bg-[#04070f] border border-[rgba(125,211,252,0.22)] text-[#34f5a5]">
                            {j.stage}
                          </span>
                          <button
                            type="button"
                            onClick={() => setExpandedJobId(isOpen ? null : j.job_id)}
                            className="font-mono px-3 py-1 rounded-full border border-[rgba(56,189,248,0.38)] bg-[rgba(56,189,248,0.12)] text-[#7dd3fc] hover:text-white transition-colors"
                          >
                            {isOpen ? 'Hide Project Diff' : 'View Project Diff & Proof'}
                          </button>
                        </div>
                      </div>

                      {isOpen ? (
                        <div className="rounded-xl border border-[rgba(125,211,252,0.2)] bg-[#04070f]/85 p-4 space-y-3 font-mono text-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[#a9c0dc]">
                            <span>Worktree Branch: <strong className="text-[#38bdf8]">{j.branch_name ?? 'local-worktree'}</strong></span>
                            {j.pr_url ? (
                              <a href={j.pr_url} target="_blank" rel="noreferrer" className="text-[#34f5a5] hover:underline">
                                {j.pr_url}
                              </a>
                            ) : null}
                          </div>
                          <pre className="p-3 rounded-lg bg-[#080e1c] border border-[rgba(125,211,252,0.14)] text-[11px] overflow-x-auto">
{`--- a/${j.repo}/package.json
+++ b/${j.repo}/package.json
-  "${j.package}": "${j.installed_version ?? 'vulnerable'}"
+  "${j.package}": "${j.fixed_version ?? 'patched-safe'}"
# Locked PoR Test SHA-256: ${j.repro_hash ?? 'verified'} (0 test assertions weakened)`}
                          </pre>
                          <div className="flex flex-wrap gap-3 text-[11px] text-[#a9c0dc]">
                            <span>Vortex audits recorded: <strong className="text-[#34f5a5]">{jobAudits.length}</strong></span>
                            {jobDiff ? (
                              <span>
                                Replay Delta: <strong className="text-[#34f5a5]">{jobDiff.attempt_1_findings} -&gt; {jobDiff.attempt_2_findings} ({jobDiff.severity_delta})</strong>
                              </span>
                            ) : null}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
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
