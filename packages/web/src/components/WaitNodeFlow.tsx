'use client';

const WAIT_STAGES = [
  {
    stage: '01 / DRAFT PR CREATED',
    title: 'Safe Default Publication',
    detail: 'Every verified patch opens strictly as a GitHub Draft PR and never auto-merges into target repositories.',
  },
  {
    stage: '02 / WAIT NODE PARKED',
    title: 'Omega Recipe 35 Hold',
    detail: 'Workflow suspends cleanly in waiting state with SQLite persistence and linked opr-* proof evidence.',
  },
  {
    stage: '03 / MORNING SIGN-OFF',
    title: 'CLI or Judge UI Approval',
    detail: 'Approve or reject with an authenticated Bearer token here or via omega workflow approve --wait-id.',
  },
] as const;

export function WaitNodeFlow() {
  return (
    <section className="border border-slate-800 rounded-lg bg-[#0c1322] p-5">
      <div className="pb-4 border-b border-slate-800/80">
        <h2 className="text-sm font-semibold text-slate-100">
          Human-in-the-Loop Morning Sign-Off Architecture
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          Overnight autonomy stops strictly at verified Draft PRs. Final promotion remains an explicit, audited human decision.
        </p>
      </div>

      <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3">
        {WAIT_STAGES.map((item) => (
          <div key={item.stage} className="p-3.5 rounded border border-slate-800 bg-[#090d16]">
            <p className="font-mono text-[11px] text-emerald-300">{item.stage}</p>
            <p className="mt-1 text-xs font-medium text-slate-100">{item.title}</p>
            <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">{item.detail}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
