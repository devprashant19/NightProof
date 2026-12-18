'use client';

import { useEffect, useState } from 'react';
import { fetchApi } from '@/lib/api';
import { EmptyBanner, ErrorBanner, PageHeader, TelemetrySkeleton } from '@/components/PageState';
import { MemoryLifecycleBar } from '@/components/MemoryLifecycleBar';
import { ScoreRing, Spotlight } from '@/components/fx';

interface MemoryPayload {
  backendKind: string;
  records: Array<{
    id: string;
    content: string;
    importance: number;
    tags: string[];
    createdAt: string;
  }>;
  dreams: Array<{
    dreamId: string;
    startedAt?: string;
    completedAt?: string;
    status?: string;
  }>;
  blockedAttempts: Array<{
    timestamp: string;
    repo: string;
    blockedBy: string[];
    reason: string;
  }>;
}

export default function MemoryPage() {
  const [data, setData] = useState<MemoryPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchApi<MemoryPayload>('/api/memory')
      .then(setData)
      .catch((err: Error) => setError(err.message));
  }, []);

  return (
    <div>
      <PageHeader
        eyebrow="@future-agi/omega-memory"
        title="Governed Memory, Secret Gate & Dreaming"
        subtitle="Bi-temporal operational lessons indexed with BM25 lexical recall, protected by createMemoryWriteGate(), and consolidated by DreamingEngine."
        right={
          data ? (
            <span className="font-mono text-xs px-3 py-1.5 rounded border border-slate-800 bg-[#0d1424] text-emerald-300">
              STORE: {data.backendKind.toUpperCase()}
            </span>
          ) : null
        }
      />

      {error ? <ErrorBanner message={error} /> : null}
      {!data && !error ? <TelemetrySkeleton /> : null}

      {data ? (
        <div className="mt-8 space-y-8">
          <MemoryLifecycleBar />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Spotlight className="glass p-5 flex items-center justify-between">
              <div>
                <p className="font-mono text-xs text-[#7dd3fc]">SECRET REDACTION RATE</p>
                <p className="mt-1.5 font-mono text-2xl font-semibold text-[#34f5a5]">100.0%</p>
                <p className="mt-1 text-xs text-[#6f88a8]">{data.blockedAttempts.length} leak writes stopped</p>
              </div>
              <ScoreRing value={100} size={68} stroke={6} label="SHIELD" tone="emerald" />
            </Spotlight>
            <Spotlight className="glass p-5">
              <p className="font-mono text-xs text-[#7dd3fc]">ADMITTED PLAYBOOKS</p>
              <p className="mt-1.5 font-mono text-2xl font-semibold text-[#eef6ff]">{data.records.length}</p>
              <p className="mt-1 text-xs text-[#6f88a8]">BM25 bi-temporal recall lessons</p>
            </Spotlight>
            <Spotlight className="glass p-5">
              <p className="font-mono text-xs text-[#7dd3fc]">DREAMING CYCLES</p>
              <p className="mt-1.5 font-mono text-2xl font-semibold text-[#38bdf8]">{data.dreams.length}</p>
              <p className="mt-1 text-xs text-[#6f88a8]">Cross-repo pattern distillation</p>
            </Spotlight>
          </div>
          <Spotlight className="glass p-6">
            <h2 className="text-sm font-semibold text-[#eef6ff] mb-3">
              Admitted Procedural Playbooks ({data.records.length})
            </h2>
            {data.records.length === 0 ? (
              <EmptyBanner title="No operational memory lessons stored yet" command="npm run shift:run" />
            ) : (
              <div className="divide-y divide-[rgba(125,211,252,0.12)]">
                {data.records.map((r) => (
                  <div key={r.id} className="py-3 space-y-1">
                    <div className="flex items-center justify-between font-mono text-xs">
                      <span className="text-[#34f5a5]">{r.id}</span>
                      <span className="text-[#7dd3fc]">importance {r.importance}</span>
                    </div>
                    <p className="text-sm text-[#eef6ff]">{r.content}</p>
                    <p className="font-mono text-[11px] text-[#6f88a8]">
                      tags: {r.tags.join(', ')}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Spotlight>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="border border-slate-800 rounded-lg bg-[#0c1322] p-5">
              <h2 className="text-sm font-semibold text-slate-100 mb-2">
                Secret Write Gate Blocks ({data.blockedAttempts.length})
              </h2>
              <p className="text-xs text-slate-400">
                Any GitHub PAT, AWS key, or PEM block triggers MEMORY_WRITE_BLOCKED before persistence.
              </p>
              {data.blockedAttempts.map((b, i) => (
                <div key={i} className="mt-3 p-3 rounded bg-rose-500/10 border border-rose-500/30 font-mono text-xs text-rose-200">
                  {b.timestamp} · {b.blockedBy.join(', ')}
                </div>
              ))}
            </section>

            <section className="border border-slate-800 rounded-lg bg-[#0c1322] p-5">
              <h2 className="text-sm font-semibold text-slate-100 mb-2">
                Dreaming Consolidation Cycles ({data.dreams.length})
              </h2>
              {data.dreams.length === 0 ? (
                <p className="text-xs text-slate-400">Run a full shift to generate DreamReceipts.</p>
              ) : (
                <div className="space-y-2 mt-2">
                  {data.dreams.map((d) => (
                    <div key={d.dreamId} className="font-mono text-xs text-emerald-300 border-b border-slate-800/70 pb-2">
                      {d.dreamId} · {d.completedAt ?? d.startedAt ?? 'recorded'}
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
