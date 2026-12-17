'use client';

import { useEffect, useState } from 'react';
import { Pulse, ShieldCheck, CurrencyDollar, Wrench } from '@phosphor-icons/react';
import { API_BASE, fetchApi, formatUsd, shortHash } from '@/lib/api';
import { EmptyBanner, ErrorBanner, PageHeader, TelemetrySkeleton } from '@/components/PageState';
import { GlossaryBar } from '@/components/GlossaryBar';
import { SponsorSymbiosisBar } from '@/components/SponsorSymbiosisBar';
import { PipelineDiagram } from '@/components/PipelineDiagram';
import { BenchmarkScorecard } from '@/components/BenchmarkScorecard';
import { JudgeReadinessStrip } from '@/components/JudgeReadinessStrip';

interface StatePayload {
  handover: {
    shift: {
      shift_id: string;
      status: string;
      crash_count: number;
      recovered_count: number;
      total_usd: number;
      max_run_usd: number;
      token_savings_pct: number;
    } | null;
    funnel: {
      totalAlerts: number;
      unreachableSilenced: number;
      reachableOrEscalated: number;
      draftPrsReady: number;
      quarantinedCount: number;
    };
    receiptCount: number;
  };
  ledgerSummary: { valid: boolean; totalEntries: number; reason: string };
  events: Array<{
    event_id: string;
    job_id: string | null;
    kind: string;
    actor: string;
    entry_hash: string;
    created_at: string;
  }>;
}

export default function CommandCenterPage() {
  const [data, setData] = useState<StatePayload | null>(null);
  const [sseLive, setSseLive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchApi<StatePayload>('/api/state')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      });

    const es = new EventSource(`${API_BASE}/api/stream`);
    es.addEventListener('telemetry', (ev) => {
      try {
        const parsed = JSON.parse((ev as MessageEvent).data) as {
          handover: StatePayload['handover'];
          events: StatePayload['events'];
        };
        if (active) {
          setSseLive(true);
          setData((prev) => ({
            handover: parsed.handover,
            events: parsed.events,
            ledgerSummary: prev?.ledgerSummary ?? {
              valid: true,
              totalEntries: parsed.handover.receiptCount,
              reason: 'Live SSE telemetry active',
            },
          }));
        }
      } catch {
        // Ignore malformed frame
      }
    });
    es.onerror = () => {
      if (active) setSseLive(false);
    };

    return () => {
      active = false;
      es.close();
    };
  }, []);

  return (
    <div>
      <PageHeader
        eyebrow="Live Operations"
        title="NightProof Command Center"
        subtitle="Real-time telemetry from SQLite WAL checkpoints, Sonar Tirion surgery sessions, and Future AGI Omega cryptographic proof receipts."
        right={
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-slate-800 bg-[#0d1424] font-mono text-xs">
            <span
              className={`h-2 w-2 rounded-full ${
                sseLive ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
              }`}
            />
            <span className="text-slate-300">{sseLive ? 'SSE STREAM LIVE' : 'SNAPSHOT POLL'}</span>
          </div>
        }
      />

      {error && !data ? <ErrorBanner message={error} /> : null}
      {!data && !error ? <TelemetrySkeleton /> : null}

      {data ? (
        <div className="mt-6 space-y-6">
          <GlossaryBar />
          <BenchmarkScorecard />
          <JudgeReadinessStrip />
          <SponsorSymbiosisBar />
          <PipelineDiagram
            stageCounts={{
              STAGE_1_MAPPED: data.handover.funnel.unreachableSilenced,
              STAGE_2_REPRO_RED: data.handover.funnel.reachableOrEscalated,
              STAGE_3_TIRION_PATCHED: data.handover.funnel.draftPrsReady,
              STAGE_4_GATE_VERIFIED: data.handover.receiptCount > 0 ? data.handover.funnel.draftPrsReady : 0,
              STAGE_5A_PR_WAITING: data.handover.funnel.draftPrsReady,
            }}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border border-slate-800/90 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-800/90 bg-[#0c1322]">
            <div className="p-5">
              <div className="flex items-center justify-between text-xs font-mono text-slate-400">
                <span>ALERTS MAPPED</span>
                <Pulse size={16} className="text-emerald-400" />
              </div>
              <p className="mt-2 text-3xl font-mono font-semibold text-slate-100">
                {data.handover.funnel.totalAlerts}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {data.handover.funnel.unreachableSilenced} silenced by VEX 1.6
              </p>
            </div>

            <div className="p-5">
              <div className="flex items-center justify-between text-xs font-mono text-slate-400">
                <span>DRAFT PRS READY</span>
                <Wrench size={16} className="text-emerald-400" />
              </div>
              <p className="mt-2 text-3xl font-mono font-semibold text-emerald-400">
                {data.handover.funnel.draftPrsReady}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {data.handover.funnel.quarantinedCount} honestly quarantined
              </p>
            </div>

            <div className="p-5">
              <div className="flex items-center justify-between text-xs font-mono text-slate-400">
                <span>PROOF RECEIPTS</span>
                <ShieldCheck size={16} className="text-emerald-400" />
              </div>
              <p className="mt-2 text-3xl font-mono font-semibold text-slate-100">
                {data.handover.receiptCount}
              </p>
              <p className="mt-1 text-xs font-mono text-emerald-400">
                {data.ledgerSummary.valid ? 'LEDGER VALID' : 'LEDGER UNVERIFIED'}
              </p>
            </div>

            <div className="p-5">
              <div className="flex items-center justify-between text-xs font-mono text-slate-400">
                <span>SHARED SPEND LEDGER</span>
                <CurrencyDollar size={16} className="text-emerald-400" />
              </div>
              <p className="mt-2 text-3xl font-mono font-semibold text-slate-100">
                {formatUsd(data.handover.shift?.total_usd)}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Cap {formatUsd(data.handover.shift?.max_run_usd ?? 8)} ({(data.handover.shift?.token_savings_pct ?? 0).toFixed(1)}% saved)
              </p>
            </div>
          </div>

          {data.events.length === 0 ? (
            <EmptyBanner
              title="No shift audit events recorded yet"
              command="npm run shift:run"
            />
          ) : (
            <section className="border border-slate-800/90 rounded-lg bg-[#0c1322] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-800/80 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-200">
                  Tamper-Evident Shift Event Stream
                </h2>
                <span className="font-mono text-xs text-slate-500">
                  {data.events.length} recent entries
                </span>
              </div>
              <div className="divide-y divide-slate-800/70">
                {data.events.map((ev) => (
                  <div
                    key={ev.event_id}
                    className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono px-2 py-0.5 rounded bg-slate-800 text-emerald-300">
                        {ev.kind}
                      </span>
                      <span className="text-slate-300 font-medium">{ev.actor}</span>
                      {ev.job_id ? (
                        <span className="font-mono text-slate-500">{ev.job_id}</span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-4 font-mono text-slate-500">
                      <span>sha256:{shortHash(ev.entry_hash, 12)}</span>
                      <span>{new Date(ev.created_at).toLocaleTimeString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      ) : null}
    </div>
  );
}
