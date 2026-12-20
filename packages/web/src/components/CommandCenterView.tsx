'use client';

import { useEffect, useState } from 'react';
import { CurrencyDollar, Pulse, ShieldCheck, Wrench } from '@phosphor-icons/react';
import { API_BASE, fetchApi, formatUsd, shortHash } from '@/lib/api';
import { BenchmarkScorecard } from '@/components/BenchmarkScorecard';
import { GlossaryBar } from '@/components/GlossaryBar';
import { JudgeReadinessStrip } from '@/components/JudgeReadinessStrip';
import { EmptyBanner, ErrorBanner, PageHeader, TelemetrySkeleton } from '@/components/PageState';
import { PipelineDiagram } from '@/components/PipelineDiagram';
import { SponsorSymbiosisBar } from '@/components/SponsorSymbiosisBar';
import { Odometer, ScoreRing, Sparkline, Spotlight } from '@/components/fx';

export interface CommandStatePayload {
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
    payload_json?: string;
    created_at: string;
  }>;
}

function derivePrTrendPoints(
  events: Array<{ kind: string; payload_json?: string }>,
  draftPrsReady: number,
): number[] {
  const milestones: number[] = [0];
  let cumulative = 0;
  for (const ev of events.slice().reverse()) {
    const isPrStage =
      ev.kind === 'STAGE_5A_PR_WAITING' ||
      (typeof ev.payload_json === 'string' && ev.payload_json.includes('STAGE_5A_PR_WAITING'));
    if (isPrStage) {
      cumulative += 1;
      milestones.push(cumulative);
    }
  }
  if (milestones.length > 1) return milestones;
  return draftPrsReady > 0 ? [0, draftPrsReady] : [0];
}

export function CommandCenterContent({
  data,
  sseLive,
  error,
}: {
  data: CommandStatePayload | null;
  sseLive: boolean;
  error: string | null;
}) {
  const funnel = data?.handover.funnel;
  const noiseCutPct =
    funnel && funnel.totalAlerts > 0
      ? Math.round((funnel.unreachableSilenced / funnel.totalAlerts) * 100)
      : 0;

  return (
    <div>
      <PageHeader
        eyebrow="Live Operations"
        title="NightProof Command Center"
        subtitle="Real-time telemetry from SQLite WAL checkpoints, Sonar Tirion surgery sessions, and Future AGI Omega cryptographic proof receipts."
        right={
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full border border-[rgba(125,211,252,0.28)] bg-[rgba(8,14,28,0.85)] font-mono text-xs">
            <span
              className={`h-2 w-2 rounded-full ${
                sseLive ? 'bg-[#34f5a5] animate-pulse' : 'bg-[#38bdf8]'
              }`}
            />
            <span className="text-slate-200">{sseLive ? 'SSE STREAM LIVE' : 'SNAPSHOT POLL'}</span>
          </div>
        }
      />

      {error && !data ? <ErrorBanner message={error} /> : null}
      {!data && !error ? <TelemetrySkeleton /> : null}

      {data && funnel ? (
        <div className="mt-6 space-y-6">
          <GlossaryBar />
          <BenchmarkScorecard />
          <JudgeReadinessStrip />
          <SponsorSymbiosisBar />
          <PipelineDiagram
            stageCounts={{
              STAGE_1_MAPPED: funnel.unreachableSilenced,
              STAGE_2_REPRO_RED: funnel.reachableOrEscalated,
              STAGE_3_TIRION_PATCHED: funnel.draftPrsReady,
              STAGE_4_GATE_VERIFIED: data.handover.receiptCount > 0 ? funnel.draftPrsReady : 0,
              STAGE_5A_PR_WAITING: funnel.draftPrsReady,
            }}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Spotlight className="glass p-5 flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs font-mono text-slate-400">
                  <Pulse size={16} className="text-[#38bdf8]" />
                  <span>ALERTS MAPPED</span>
                </div>
                <p className="mt-2 text-3xl font-mono font-semibold text-slate-100">
                  <Odometer value={funnel.totalAlerts} whenInView={false} />
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {funnel.unreachableSilenced} silenced by VEX 1.6
                </p>
              </div>
              <ScoreRing value={noiseCutPct} size={74} stroke={7} label="VEX CUT" tone="cyan" />
            </Spotlight>

            <Spotlight className="glass p-5">
              <div className="flex items-center justify-between text-xs font-mono text-slate-400">
                <span>DRAFT PRS READY</span>
                <Wrench size={16} className="text-[#34f5a5]" />
              </div>
              <div className="mt-2 flex items-end justify-between gap-2">
                <p className="text-3xl font-mono font-semibold text-[#34f5a5]">
                  <Odometer value={funnel.draftPrsReady} whenInView={false} />
                </p>
                <Sparkline
                  points={derivePrTrendPoints(data.events, funnel.draftPrsReady)}
                  width={92}
                  height={32}
                  color="#34f5a5"
                  label="Draft PR trend"
                />
              </div>
              <p className="mt-1 text-xs text-slate-400">
                {funnel.quarantinedCount} honestly quarantined
              </p>
            </Spotlight>

            <Spotlight className="glass p-5">
              <div className="flex items-center justify-between text-xs font-mono text-slate-400">
                <span>PROOF RECEIPTS</span>
                <ShieldCheck size={16} className="text-[#38bdf8]" />
              </div>
              <p className="mt-2 text-3xl font-mono font-semibold text-slate-100">
                <Odometer value={data.handover.receiptCount} whenInView={false} />
              </p>
              <p className="mt-1 text-xs font-mono text-[#34f5a5]">
                {data.ledgerSummary.valid ? 'LEDGER VALID' : 'LEDGER UNVERIFIED'}
              </p>
            </Spotlight>

            <Spotlight className="glass p-5">
              <div className="flex items-center justify-between text-xs font-mono text-slate-400">
                <span>SHARED SPEND LEDGER</span>
                <CurrencyDollar size={16} className="text-[#38bdf8]" />
              </div>
              <p className="mt-2 text-3xl font-mono font-semibold text-slate-100">
                {formatUsd(data.handover.shift?.total_usd)}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Cap {formatUsd(data.handover.shift?.max_run_usd ?? 8)} (
                {(data.handover.shift?.token_savings_pct ?? 0).toFixed(1)}% saved)
              </p>
            </Spotlight>
          </div>

          {data.events.length === 0 ? (
            <EmptyBanner title="No shift audit events recorded yet" command="npm run shift:run" />
          ) : (
            <Spotlight className="glass overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[rgba(125,211,252,0.12)] flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-100">
                  Tamper-Evident Shift Event Stream
                </h2>
                <span className="font-mono text-xs text-[#7dd3fc]">
                  {data.events.length} recent entries
                </span>
              </div>
              <div className="divide-y divide-[rgba(125,211,252,0.08)]">
                {data.events.map((ev) => (
                  <div
                    key={ev.event_id}
                    className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono px-2 py-0.5 rounded bg-[rgba(56,189,248,0.14)] text-[#7dd3fc] border border-[rgba(56,189,248,0.24)]">
                        {ev.kind}
                      </span>
                      <span className="text-slate-200 font-medium">{ev.actor}</span>
                      {ev.job_id ? <span className="font-mono text-slate-400">{ev.job_id}</span> : null}
                    </div>
                    <div className="flex items-center gap-4 font-mono text-slate-400">
                      <span>sha256:{shortHash(ev.entry_hash, 12)}</span>
                      <span>{new Date(ev.created_at).toLocaleTimeString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            </Spotlight>
          )}
        </div>
      ) : null}
    </div>
  );
}

export function CommandCenterView() {
  const [data, setData] = useState<CommandStatePayload | null>(null);
  const [sseLive, setSseLive] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchApi<CommandStatePayload>('/api/state')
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
          handover: CommandStatePayload['handover'];
          events: CommandStatePayload['events'];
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

  return <CommandCenterContent data={data} sseLive={sseLive} error={error} />;
}
