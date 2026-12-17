'use client';

import { useEffect, useState } from 'react';
import { fetchApi } from '@/lib/api';
import { EmptyBanner, ErrorBanner, PageHeader, TelemetrySkeleton } from '@/components/PageState';
import { MemoryLifecycleBar } from '@/components/MemoryLifecycleBar';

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
        <div className="mt-6 space-y-8">
          <MemoryLifecycleBar />
          <section className="border border-slate-800 rounded-lg bg-[#0c1322] p-5">
            <h2 className="text-sm font-semibold text-slate-100 mb-3">
              Admitted Procedural Playbooks ({data.records.length})
            </h2>
            {data.records.length === 0 ? (
              <EmptyBanner title="No operational memory lessons stored yet" command="npm run shift:run" />
            ) : (
              <div className="divide-y divide-slate-800/70">
                {data.records.map((r) => (
                  <div key={r.id} className="py-3 space-y-1">
                    <div className="flex items-center justify-between font-mono text-xs">
                      <span className="text-emerald-300">{r.id}</span>
                      <span className="text-slate-400">importance {r.importance}</span>
                    </div>
                    <p className="text-sm text-slate-200">{r.content}</p>
                    <p className="font-mono text-[11px] text-slate-500">
                      tags: {r.tags.join(', ')}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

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
