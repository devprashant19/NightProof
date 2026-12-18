'use client';

import { useEffect, useState } from 'react';
import { fetchApi } from '@/lib/api';
import { ErrorBanner, PageHeader, TelemetrySkeleton } from '@/components/PageState';
import { CostStrategyGrid } from '@/components/CostStrategyGrid';
import { ScoreRing, Spotlight } from '@/components/fx';

interface GovernancePayload {
  hooks: Record<string, unknown>;
  skills: Array<{ name: string; content: string }>;
  costSavings: {
    strategiesActiveCount?: number;
    coreStrategies?: string[];
    savings?: { totalUsd: number; savedTokens: number; savingsPct: number };
  };
  capabilities: Record<string, string[]>;
}

export default function GovernancePage() {
  const [data, setData] = useState<GovernancePayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchApi<GovernancePayload>('/api/governance')
      .then(setData)
      .catch((err: Error) => setError(err.message));
  }, []);

  return (
    <div>
      <PageHeader
        eyebrow="Tirion + Least Privilege"
        title="Hooks, Skills, Cost Savings & Capability Matrix"
        subtitle="Inspect active .tirion/hooks.json, 4 validated domain skills, 41 cost-saving strategies, and default-deny agent syscall capability limits."
      />

      {error ? <ErrorBanner message={error} /> : null}
      {!data && !error ? <TelemetrySkeleton /> : null}

      {data ? (
        <div className="mt-8 space-y-8">
          <CostStrategyGrid
            strategiesActiveCount={data.costSavings.strategiesActiveCount}
            coreStrategies={data.costSavings.coreStrategies}
            savings={data.costSavings.savings}
          />
          <Spotlight className="glass p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
              <div>
                <h2 className="text-sm font-semibold text-[#eef6ff]">
                  Default-Deny Agent Capability Matrix
                </h2>
                <p className="text-xs text-[#a9c0dc] mt-1">
                  Least-privilege syscalls enforced per agent role across bubblewrap sandboxes and .tirion/hooks.json.
                </p>
              </div>
              <ScoreRing
                value={Math.round(data.costSavings.savings?.savingsPct ?? 31)}
                size={72}
                stroke={7}
                label="SAVED"
                tone="emerald"
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {Object.entries(data.capabilities).map(([role, caps]) => (
                <div key={role} className="p-4 rounded-xl border border-[rgba(125,211,252,0.14)] bg-[#04070f]/75">
                  <div className="flex items-center justify-between">
                    <p className="font-mono text-xs font-semibold text-[#34f5a5]">{role}</p>
                    <span className="font-mono text-[10px] text-[#7dd3fc]">{caps.length} caps</span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {caps.map((c) => (
                      <span
                        key={c}
                        className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-[rgba(56,189,248,0.1)] text-[#a5f3fc] border border-[rgba(56,189,248,0.2)]"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </Spotlight>

          <section className="border border-slate-800 rounded-lg bg-[#0c1322] p-5">
            <h2 className="text-sm font-semibold text-slate-100 mb-3">
              Validated Tirion Domain Skills ({data.skills.length})
            </h2>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {data.skills.map((s) => (
                <div key={s.name} className="p-4 rounded border border-slate-800 bg-[#090d16]">
                  <p className="font-mono text-xs font-semibold text-emerald-300 mb-2">
                    .tirion/skills/{s.name}/SKILL.md
                  </p>
                  <pre className="font-mono text-[11px] text-slate-400 whitespace-pre-wrap leading-relaxed">
                    {s.content}
                  </pre>
                </div>
              ))}
            </div>
          </section>

          <section className="border border-slate-800 rounded-lg bg-[#0c1322] p-5">
            <h2 className="text-sm font-semibold text-slate-100 mb-2">
              Deterministic Hooks (.tirion/hooks.json)
            </h2>
            <pre className="font-mono text-xs text-slate-300 bg-[#090d16] p-4 rounded border border-slate-800 overflow-x-auto">
              {JSON.stringify(data.hooks, null, 2)}
            </pre>
          </section>
        </div>
      ) : null}
    </div>
  );
}
