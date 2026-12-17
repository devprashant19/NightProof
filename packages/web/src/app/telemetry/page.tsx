'use client';

import { useEffect, useState } from 'react';
import { fetchApi } from '@/lib/api';
import { ErrorBanner, PageHeader, TelemetrySkeleton } from '@/components/PageState';

interface TelemetrySpansPayload {
  otel: {
    protocol: string;
    generatedAt: string;
    spanCount: number;
    spans: Array<{
      spanId: string;
      name: string;
      startTimeUnixNano: string;
      endTimeUnixNano: string;
      status?: { code?: string };
    }>;
    stageLatencies: Array<{
      stage: string;
      count: number;
      p50Ms: number;
      p95Ms: number;
      maxMs: number;
    }>;
  };
  cluster: {
    nodesCount: number;
    totalTenants: number;
    uniqueOwnersAssigned: number;
    fencedConflictsPrevented: number;
    duplicateGrants: number;
    nodeRuns: Array<{
      workerId: string;
      acquiredRepos: string[];
      deniedRepos: string[];
      processedJobs: number;
      released: boolean;
    }>;
  };
  ciWatch: Array<{
    jobId: string;
    cveId: string;
    repo: string;
    prUrl: string;
    tirionSessionId: string | null;
    stage: string;
    gateStatus: string;
    watchCommand: string;
  }>;
  automations: string[];
  latestShiftLogFile: string | null;
  totalShiftEvents: number;
}

export default function OtelScaleTelemetryPage() {
  const [data, setData] = useState<TelemetrySpansPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchApi<TelemetrySpansPayload>('/api/telemetry/spans')
      .then(setData)
      .catch((err: Error) => setError(err.message));
  }, []);

  return (
    <div>
      <PageHeader
        eyebrow="Cookbook 57 & 73 + Tirion CI Watch"
        title="OpenTelemetry Spans & Multi-Node Scale"
        subtitle="Inspect W3C OTLP stage waterfalls, horizontal SQLite WAL tenant-lease fencing across concurrent Omega worker nodes, zero-cost automations, and Draft PR CI feedback loops."
      />

      {error ? <ErrorBanner message={error} /> : null}
      {!data && !error ? <TelemetrySkeleton /> : null}

      {data ? (
        <div className="mt-6 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="p-4 rounded-lg border border-slate-800 bg-[#0c1322]">
              <p className="font-mono text-[11px] text-slate-400">OTLP SPANS EMITTED</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-emerald-400">
                {data.otel.spanCount}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                {data.totalShiftEvents} total events in {data.latestShiftLogFile ?? 'shift buffer'}
              </p>
            </div>
            <div className="p-4 rounded-lg border border-slate-800 bg-[#0c1322]">
              <p className="font-mono text-[11px] text-slate-400">CONCURRENT WORKER NODES</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-slate-100">
                {data.cluster.nodesCount}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                {data.cluster.uniqueOwnersAssigned}/{data.cluster.totalTenants} tenant leases owned
              </p>
            </div>
            <div className="p-4 rounded-lg border border-slate-800 bg-[#0c1322]">
              <p className="font-mono text-[11px] text-slate-400">FENCED DUPLICATE GRANTS</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-emerald-400">
                {data.cluster.duplicateGrants}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                {data.cluster.fencedConflictsPrevented} race collisions safely fenced
              </p>
            </div>
            <div className="p-4 rounded-lg border border-slate-800 bg-[#0c1322]">
              <p className="font-mono text-[11px] text-slate-400">TIRION AUTOMATIONS &amp; CI WATCH</p>
              <p className="mt-1 font-mono text-2xl font-semibold text-slate-100">
                {data.automations.length} / {data.ciWatch.length}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Zero-cost precheck TOMLs / watched Draft PRs
              </p>
            </div>
          </div>

          <section className="border border-slate-800 rounded-lg bg-[#0c1322] p-5">
            <h2 className="text-sm font-semibold text-slate-100">
              Multi-Node SQLite WAL Tenant-Lease Fencing (Cookbook 73)
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Proves horizontal worker scaling across repository tenants without duplicate patching or lock contention.
            </p>
            <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
              {data.cluster.nodeRuns.map((node) => (
                <div key={node.workerId} className="p-4 rounded border border-slate-800 bg-[#090d16]">
                  <div className="flex items-center justify-between font-mono text-xs">
                    <span className="text-emerald-300 font-semibold">{node.workerId}</span>
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                      {node.released ? 'LEASE RELEASED' : 'ACTIVE'}
                    </span>
                  </div>
                  <p className="mt-2 font-mono text-[11px] text-slate-400">
                    Acquired: {node.acquiredRepos.length} | Fenced denials: {node.deniedRepos.length}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {node.acquiredRepos.slice(0, 4).map((repo) => (
                      <span
                        key={repo}
                        className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/30"
                      >
                        {repo}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="border border-slate-800 rounded-lg bg-[#0c1322] p-5">
              <h2 className="text-sm font-semibold text-slate-100">
                W3C OpenTelemetry Stage Latencies (Cookbook 57)
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Aggregated p50, p95, and max duration per pipeline stage from @future-agi/omega-core OTLP spans.
              </p>
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 font-mono text-[11px] text-slate-400">
                      <th className="py-2 pr-3">Stage</th>
                      <th className="py-2 pr-3">Spans</th>
                      <th className="py-2 pr-3">p50 ms</th>
                      <th className="py-2 pr-3">p95 ms</th>
                      <th className="py-2">Max ms</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 font-mono">
                    {data.otel.stageLatencies.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-3 text-slate-500">
                          No OTLP spans recorded yet in this environment.
                        </td>
                      </tr>
                    ) : (
                      data.otel.stageLatencies.map((st) => (
                        <tr key={st.stage}>
                          <td className="py-2 pr-3 text-emerald-300">{st.stage}</td>
                          <td className="py-2 pr-3 text-slate-300">{st.count}</td>
                          <td className="py-2 pr-3 text-slate-200">{st.p50Ms.toFixed(0)}</td>
                          <td className="py-2 pr-3 text-slate-200">{st.p95Ms.toFixed(0)}</td>
                          <td className="py-2 text-slate-400">{st.maxMs.toFixed(0)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="border border-slate-800 rounded-lg bg-[#0c1322] p-5">
              <h2 className="text-sm font-semibold text-slate-100">
                Tirion PR Watch &amp; Zero-Cost Automations
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Closed-loop remote GitHub Actions CI monitoring and deterministic $0 precheck triggers.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {data.automations.map((auto) => (
                  <span
                    key={auto}
                    className="font-mono text-[11px] px-2.5 py-1 rounded border border-slate-700 bg-[#090d16] text-emerald-300"
                  >
                    .tirion/automations/{auto}
                  </span>
                ))}
              </div>
              <div className="mt-4 space-y-2.5">
                {data.ciWatch.length === 0 ? (
                  <p className="text-xs text-slate-500">No active Draft PRs awaiting watch.</p>
                ) : (
                  data.ciWatch.map((pr) => (
                    <div key={pr.jobId} className="p-3 rounded border border-slate-800 bg-[#090d16]">
                      <div className="flex items-center justify-between font-mono text-xs">
                        <span className="text-emerald-300">{pr.cveId}</span>
                        <span className="text-slate-300">{pr.gateStatus}</span>
                      </div>
                      <p className="mt-1 font-mono text-[11px] text-slate-400 truncate">{pr.prUrl}</p>
                      <p className="mt-1 font-mono text-[10px] text-slate-500 truncate">{pr.watchCommand}</p>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      ) : null}
    </div>
  );
}
