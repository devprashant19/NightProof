'use client';

import { useEffect, useState } from 'react';
import { DownloadSimple, Eye } from '@phosphor-icons/react';
import { fetchApi } from '@/lib/api';
import { EmptyBanner, ErrorBanner, PageHeader, TelemetrySkeleton } from '@/components/PageState';
import { BlastRadiusBreakdown } from '@/components/BlastRadiusBreakdown';
import { ComplianceExportBar } from '@/components/ComplianceExportBar';
import { SeverityBreakdownBar } from '@/components/SeverityBreakdownBar';
import { VexInspectorDrawer } from '@/components/VexInspectorDrawer';

interface ReachabilityPayload {
  jobs: Array<{
    job_id: string;
    repo: string;
    cve_id: string;
    package: string;
    installed_version: string;
    fixed_version: string | null;
    cvss: number;
    reachability_status: string;
    blast_radius: number;
    stage: string;
  }>;
  debates: Array<{
    debate_id: string;
    job_id: string;
    verdict: string;
    confidence: number;
    dissent_json: string;
  }>;
  vexDocs: Array<{ file: string; data: unknown }>;
}

export default function ReachabilityPage() {
  const [data, setData] = useState<ReachabilityPayload | null>(null);
  const [metrics, setMetrics] = useState<{
    noiseReductionPct: number;
    byRepo: Array<{ repo: string; total: number; silenced: number; reachable: number; patched: number }>;
  } | null>(null);
  const [filter, setFilter] = useState<'ALL' | 'REACHABLE' | 'UNREACHABLE'>('ALL');
  const [selectedVex, setSelectedVex] = useState<{ file: string; data: unknown } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetchApi<ReachabilityPayload>('/api/reachability'),
      fetchApi<{
        noiseReductionPct: number;
        byRepo: Array<{ repo: string; total: number; silenced: number; reachable: number; patched: number }>;
      }>('/api/metrics/summary').catch(() => null),
    ])
      .then(([reach, summary]) => {
        setData(reach);
        if (summary) setMetrics(summary);
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  const downloadVex = (file: string, content: unknown) => {
    const blob = new Blob([JSON.stringify(content, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = file;
    a.click();
    URL.revokeObjectURL(url);
  };

  const jobs =
    data?.jobs.filter((j) =>
      filter === 'ALL'
        ? true
        : filter === 'UNREACHABLE'
          ? j.reachability_status === 'UNREACHABLE'
          : j.reachability_status !== 'UNREACHABLE',
    ) ?? [];

  return (
    <div>
      <PageHeader
        eyebrow="Static AST & CycloneDX VEX 1.6"
        title="CVE Reachability Explorer"
        subtitle="Call-graph reachability proof via ts-morph + OSV.dev, Blast-Radius risk scoring, Society Debate dissent logs, and downloadable CycloneDX VEX 1.6 artifacts."
        right={
          <div className="inline-flex rounded-md border border-slate-800 bg-[#0d1424] p-1 font-mono text-xs">
            {(['ALL', 'REACHABLE', 'UNREACHABLE'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`px-3 py-1 rounded transition-colors ${
                  filter === tab ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        }
      />

      {error ? <ErrorBanner message={error} /> : null}
      {!data && !error ? <TelemetrySkeleton /> : null}

      {data ? (
        <div className="mt-6 space-y-8">
          <ComplianceExportBar />
          {metrics ? (
            <SeverityBreakdownBar
              byRepo={metrics.byRepo}
              noiseReductionPct={metrics.noiseReductionPct}
            />
          ) : null}
          <BlastRadiusBreakdown />

          {data.vexDocs.length > 0 ? (
            <section className="border border-slate-800 rounded-lg bg-[#0c1322] p-5">
              <h2 className="text-sm font-semibold text-slate-100 mb-3">
                Signed CycloneDX VEX 1.6 Artifacts ({data.vexDocs.length})
              </h2>
              <div className="flex flex-wrap gap-3">
                {data.vexDocs.map((v) => (
                  <div key={v.file} className="inline-flex rounded-md border border-slate-700 bg-slate-900 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setSelectedVex(v)}
                      className="inline-flex items-center gap-2 px-3 py-2 hover:bg-slate-800 text-xs font-mono text-slate-200"
                    >
                      <Eye size={15} className="text-emerald-400" />
                      <span>{v.file}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadVex(v.file, v.data)}
                      aria-label={`Download ${v.file}`}
                      className="px-2.5 py-2 border-l border-slate-700 hover:bg-slate-800 text-slate-400 hover:text-emerald-300"
                    >
                      <DownloadSimple size={15} />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          <VexInspectorDrawer doc={selectedVex} onClose={() => setSelectedVex(null)} />

          {jobs.length === 0 ? (
            <EmptyBanner title="No CVE reachability records match this filter" command="npm run scan:targets" />
          ) : (
            <div className="border border-slate-800 rounded-lg bg-[#0c1322] overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-800 font-mono text-slate-400 bg-[#0b111e]">
                  <tr>
                    <th className="px-4 py-3">CVE</th>
                    <th className="px-4 py-3">Repository</th>
                    <th className="px-4 py-3">Package</th>
                    <th className="px-4 py-3">CVSS</th>
                    <th className="px-4 py-3">Blast</th>
                    <th className="px-4 py-3">Verdict</th>
                    <th className="px-4 py-3">Stage</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {jobs.map((j) => (
                    <tr key={j.job_id} className="hover:bg-slate-800/30">
                      <td className="px-4 py-3 font-mono text-slate-100">{j.cve_id}</td>
                      <td className="px-4 py-3 text-slate-300">{j.repo}</td>
                      <td className="px-4 py-3 font-mono text-slate-300">
                        {j.package}@{j.installed_version}
                        {j.fixed_version ? ` -> ${j.fixed_version}` : ''}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-200">{j.cvss.toFixed(1)}</td>
                      <td className="px-4 py-3 font-mono text-slate-300">{j.blast_radius}</td>
                      <td className="px-4 py-3 font-mono">
                        <span
                          className={
                            j.reachability_status === 'UNREACHABLE'
                              ? 'text-slate-400'
                              : 'text-amber-300'
                          }
                        >
                          {j.reachability_status}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-emerald-300">{j.stage}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {data.debates.length > 0 ? (
            <section className="border border-slate-800 rounded-lg bg-[#0c1322] p-5">
              <h2 className="text-sm font-semibold text-slate-100 mb-3">
                Omega Society Peer-Review Debates & Dissent ({data.debates.length})
              </h2>
              <div className="divide-y divide-slate-800/70">
                {data.debates.map((d) => (
                  <div key={d.debate_id} className="py-3 text-xs space-y-1">
                    <div className="flex items-center justify-between font-mono">
                      <span className="text-emerald-300">{d.job_id}</span>
                      <span className="text-slate-300">
                        Verdict: {d.verdict} (confidence {(d.confidence * 100).toFixed(0)}%)
                      </span>
                    </div>
                    <p className="font-mono text-slate-400">{d.dissent_json}</p>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
