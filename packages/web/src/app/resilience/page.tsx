'use client';

import { useEffect, useState } from 'react';
import { Lightning } from '@phosphor-icons/react';
import { fetchApi } from '@/lib/api';
import { ErrorBanner, PageHeader, TelemetrySkeleton } from '@/components/PageState';
import { CrashRecoveryTimeline } from '@/components/CrashRecoveryTimeline';

interface ResilienceState {
  handover: {
    shift: {
      shift_id: string;
      started_at: string;
      ended_at: string | null;
      status: string;
      crash_count: number;
      recovered_count: number;
    } | null;
  };
  events: Array<{
    event_id: string;
    kind: string;
    actor: string;
    payload_json: string;
    created_at: string;
  }>;
}

export default function ResiliencePage() {
  const [data, setData] = useState<ResilienceState | null>(null);
  const [token, setToken] = useState('');
  const [drillOut, setDrillOut] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchApi<ResilienceState>('/api/state')
      .then(setData)
      .catch((err: Error) => setError(err.message));
  }, []);

  const triggerChaos = async (e: React.FormEvent) => {
    e.preventDefault();
    setRunning(true);
    setDrillOut(null);
    try {
      const res = await fetchApi<{ passed: boolean; stdout: string; stderr: string }>(
        '/api/chaos/pull-the-plug',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      );
      setDrillOut(res.stdout || res.stderr);
    } catch (err) {
      setDrillOut((err as Error).message);
    } finally {
      setRunning(false);
    }
  };

  return (
    <div>
      <PageHeader
        eyebrow="SIGKILL Pull-the-Plug Resilience"
        title="Crash Recovery & Shift Audit"
        subtitle="Proves survival across hard kill -9 mid-stage termination via SQLite WAL + Omega sweepStaleSessions() + Mailbox claim takeover with zero repeated stages."
      />

      {error ? <ErrorBanner message={error} /> : null}
      {!data && !error ? <TelemetrySkeleton /> : null}

      {data ? (
        <div className="mt-6 space-y-6">
          <CrashRecoveryTimeline />
          <div className="grid grid-cols-1 sm:grid-cols-3 border border-slate-800 rounded-lg divide-y sm:divide-y-0 sm:divide-x divide-slate-800 bg-[#0c1322]">
            <div className="p-5">
              <p className="font-mono text-xs text-slate-400">SHIFT STATUS</p>
              <p className="mt-2 font-mono text-xl text-emerald-400 uppercase">
                {data.handover.shift?.status ?? 'IDLE'}
              </p>
            </div>
            <div className="p-5">
              <p className="font-mono text-xs text-slate-400">SIGKILL CRASHES</p>
              <p className="mt-2 font-mono text-2xl text-slate-100">
                {data.handover.shift?.crash_count ?? 0}
              </p>
            </div>
            <div className="p-5">
              <p className="font-mono text-xs text-slate-400">CLEAN RECOVERIES</p>
              <p className="mt-2 font-mono text-2xl text-emerald-400">
                {data.handover.shift?.recovered_count ?? 0}
              </p>
            </div>
          </div>

          <section className="border border-slate-800 rounded-lg bg-[#0c1322] p-5">
            <h2 className="text-sm font-semibold text-slate-100">
              Authenticated Judge Chaos Trigger (Live kill -9 Drill)
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Spawns an isolated worker, advances to STAGE_2_REPRO_RED, fires SIGKILL, and verifies stage_1_runs === 1 after recovery.
            </p>
            <form onSubmit={triggerChaos} className="mt-4 flex flex-col sm:flex-row gap-3">
              <input
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="JUDGE_DEMO_TOKEN"
                aria-label="Judge Demo Token"
                className="flex-1 px-3 py-2 rounded-md border border-slate-700 bg-[#090d16] font-mono text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
              />
              <button
                type="submit"
                disabled={running || !token}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md bg-emerald-500 text-slate-950 font-mono text-xs font-semibold hover:bg-emerald-400 disabled:opacity-50"
              >
                <Lightning size={15} weight="fill" />
                <span>{running ? 'Running SIGKILL Drill...' : 'Execute Live SIGKILL Drill'}</span>
              </button>
            </form>
            {drillOut ? (
              <pre className="mt-4 p-4 rounded bg-[#090d16] border border-slate-800 font-mono text-xs text-emerald-300 overflow-x-auto">
                {drillOut}
              </pre>
            ) : null}
          </section>
        </div>
      ) : null}
    </div>
  );
}
