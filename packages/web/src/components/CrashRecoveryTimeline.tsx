'use client';

const RECOVERY_PHASES = [
  {
    phase: 'T+0s / SIGKILL',
    title: 'Mid-Stage Process Termination',
    detail: 'Active worker process is hard-killed (kill -9) without graceful shutdown hooks.',
  },
  {
    phase: 'T+1s / SQLITE WAL',
    title: 'Durable Checkpoint & Audit Tail',
    detail: 'All completed FSM transitions remain ACID-committed in SQLite WAL plus append-only JSONL.',
  },
  {
    phase: 'T+2s / OMEGA SWEEP',
    title: 'sweepStaleSessions() & Lease Takeover',
    detail: 'Commander detects stale worker leases, reclaims orphaned work, and increments recovered_count.',
  },
  {
    phase: 'T+3s / RESUME',
    title: 'Idempotent Stage Continuation',
    detail: 'Workflow resumes from the last uncompleted FSM stage via tirion_session_id without duplicate scans.',
  },
] as const;

export function CrashRecoveryTimeline() {
  return (
    <section className="border border-slate-800 rounded-lg bg-[#0c1322] p-5">
      <div className="pb-4 border-b border-slate-800/80">
        <h2 className="text-sm font-semibold text-slate-100">
          Pull-the-Plug Survival Protocol (SQLite WAL + Omega Leases)
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          Designed for unattended 6+ hour shifts: hard worker restarts never lose scanned advisories, PoR locks, or proof ledger chains.
        </p>
      </div>

      <div className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        {RECOVERY_PHASES.map((item) => (
          <div key={item.phase} className="p-3.5 rounded border border-slate-800 bg-[#090d16]">
            <p className="font-mono text-[11px] text-emerald-300">{item.phase}</p>
            <p className="mt-1 text-xs font-medium text-slate-100">{item.title}</p>
            <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">{item.detail}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
