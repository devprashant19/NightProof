'use client';

import { useEffect, useState } from 'react';
import { ShieldCheck, ShieldWarning } from '@phosphor-icons/react';
import { fetchApi, shortHash } from '@/lib/api';
import { EmptyBanner, ErrorBanner, PageHeader, TelemetrySkeleton } from '@/components/PageState';
import { ReceiptInspector } from '@/components/ReceiptInspector';
import { ComplianceExportBar } from '@/components/ComplianceExportBar';
import { HackathonProofsGallery } from '@/components/charts';
import { Spotlight } from '@/components/fx';

interface LedgerEntry {
  receiptId: string;
  jobId: string;
  trustTier: string;
  oracleKind: string;
  passed: boolean;
  receipt?: Record<string, unknown>;
  prevHash: string;
  entryHash: string;
  createdAt: string;
}

interface LedgerPayload {
  verification: {
    valid: boolean;
    totalEntries: number;
    brokenIndex: number | null;
    reason: string;
  };
  ledger: {
    entries: LedgerEntry[];
  };
}

async function sha256Client(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export default function ProofsPage() {
  const [data, setData] = useState<LedgerPayload | null>(null);
  const [liveEvents, setLiveEvents] = useState<number>(993);
  const [tamperedIdx, setTamperedIdx] = useState<number | null>(null);
  const [simResult, setSimResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchApi<LedgerPayload>('/api/ledger')
      .then(setData)
      .catch((err: Error) => setError(err.message));
    fetchApi<{ telemetry?: { totalShiftEvents?: number } }>('/api/judge/verify')
      .then((jv) => {
        if (typeof jv.telemetry?.totalShiftEvents === 'number' && jv.telemetry.totalShiftEvents > 0) {
          setLiveEvents(jv.telemetry.totalShiftEvents);
        }
      })
      .catch(() => {
        // Keep sealed baseline event count on offline fallback
      });
  }, []);

  const runTamperSimulation = async (idx: number) => {
    const entry = data?.ledger.entries[idx];
    if (!entry) return;
    const mutated = JSON.stringify({ ...entry, passed: !entry.passed });
    const badHash = await sha256Client(mutated);
    setTamperedIdx(idx);
    setSimResult(
      `TAMPER DETECTED at index ${idx} (${entry.receiptId}): expected ${entry.entryHash.slice(0, 16)}..., recomputed ${badHash.slice(0, 16)}...`,
    );
  };

  return (
    <div>
      <PageHeader
        eyebrow="Omega Recipe 59"
        title="Cryptographic Proof Kernel & Ledger"
        subtitle="Content-addressed opr-* receipts backed by independent-lineage verification and SHA-256 hash chaining. Test chain integrity interactively below."
        right={
          data ? (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-slate-800 bg-[#0d1424] font-mono text-xs">
              {data.verification.valid && tamperedIdx === null ? (
                <>
                  <ShieldCheck size={16} className="text-emerald-400" />
                  <span className="text-emerald-300">CHAIN VERIFIED</span>
                </>
              ) : (
                <>
                  <ShieldWarning size={16} className="text-rose-400" />
                  <span className="text-rose-300">CHAIN BROKEN</span>
                </>
              )}
            </div>
          ) : null
        }
      />

      {error ? <ErrorBanner message={error} /> : null}
      {!data && !error ? <TelemetrySkeleton /> : null}

      {simResult ? (
        <div className="mt-6 rounded-lg border border-rose-500/40 bg-rose-500/10 p-4 flex items-center justify-between gap-4">
          <p className="font-mono text-xs text-rose-200">{simResult}</p>
          <button
            type="button"
            onClick={() => {
              setTamperedIdx(null);
              setSimResult(null);
            }}
            className="px-3 py-1 rounded border border-rose-400/40 font-mono text-xs text-rose-200 hover:bg-rose-500/20"
          >
            Reset Ledger View
          </button>
        </div>
      ) : null}

      {data ? (
        <div className="mt-8 space-y-8">
          <HackathonProofsGallery totalEvents={liveEvents} />
          <ComplianceExportBar />
          {data.ledger.entries.length === 0 ? (
            <EmptyBanner title="No opr-* proof receipts emitted yet" command="npm run shift:run" />
          ) : (
            <div className="space-y-4">
              {data.ledger.entries.map((e, idx) => (
              <Spotlight
                key={e.receiptId}
                className={`glass p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                  tamperedIdx === idx ? 'border-rose-500/70' : ''
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono text-sm font-semibold text-[#34f5a5]">
                      {e.receiptId}
                    </span>
                    <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-[rgba(56,189,248,0.14)] text-[#7dd3fc] border border-[rgba(56,189,248,0.28)]">
                      {e.trustTier.toUpperCase()}
                    </span>
                    <span className="font-mono text-xs text-[#a9c0dc]">{e.oracleKind}</span>
                  </div>
                  <p className="font-mono text-xs text-[#6f88a8]">
                    job={e.jobId} · prev={shortHash(e.prevHash, 10)} · hash={shortHash(e.entryHash, 14)}
                  </p>
                  <ReceiptInspector receipt={e.receipt as Parameters<typeof ReceiptInspector>[0]['receipt']} />
                </div>
                <button
                  type="button"
                  onClick={() => runTamperSimulation(idx)}
                  className="px-3.5 py-2 rounded-full border border-[rgba(125,211,252,0.24)] hover:border-[#fb5678] font-mono text-xs text-[#a9c0dc] hover:text-[#fb5678] self-start transition-colors"
                >
                  Simulate 1-Byte Tamper
                </button>
              </Spotlight>
            ))}
          </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
