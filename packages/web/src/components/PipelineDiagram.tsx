'use client';

import { useState } from 'react';

const STAGES = [
  {
    id: 'STAGE_1_MAPPED',
    label: '1. AST Reachability Scout',
    actor: 'ReachabilityScout',
    summary: 'Queries live OSV.dev + GHSA advisories, parses repo AST once via ts-morph, silences unreachable CVEs with CycloneDX VEX 1.6.',
    invariant: 'Strict abstention: dynamic require()/eval() triggers INDETERMINATE_ESCALATE + Society Debate.',
  },
  {
    id: 'STAGE_2_REPRO_RED',
    label: '2. Red PoR Lock',
    actor: 'ReproArchitect',
    summary: 'Spins up isolated .worktrees/cve-* branch, writes deterministic failing PoR test, locks assertions with SHA-256 repro_hash.',
    invariant: 'Baseline test MUST exit non-zero before TirionSurgeon is admitted.',
  },
  {
    id: 'STAGE_3_TIRION_PATCHED',
    label: '3. Headless Tirion Surgery',
    actor: 'TirionSurgeon (Recipe 53 + 52)',
    summary: 'Executes major upgrade inside worktree under Vortex Guide/Verify/Solve, escalating to VerifiedTaskTree + RuntimeToolForge on >2 failures.',
    invariant: 'Persists tirion_session_id for SIGKILL --resume recovery; tracks 41 cost strategies.',
  },
  {
    id: 'STAGE_4_GATE_VERIFIED',
    label: '4. Independent Proof Kernel',
    actor: 'GatekeeperVerifier (Recipe 59)',
    summary: 'Verifies SHA-256 PoR lock, full tests, SonarQube Cloud Quality Gate, and distinct-lineage LLM review.',
    invariant: 'Enforces producer-lineage-conflict; self-graded receipts are hard-rejected.',
  },
  {
    id: 'STAGE_5A_PR_WAITING',
    label: '5. Draft PR & Wait Node',
    actor: 'Approval Gate (Recipe 35)',
    summary: 'Opens Draft PR with opr-* receipts and parks workflow at durable Morning Approval Wait Node (or Saga quarantines failures).',
    invariant: 'Zero unverified auto-merges; 1-click Approve or Reject from Console or CLI.',
  },
] as const;

export function PipelineDiagram({
  stageCounts = {},
}: {
  stageCounts?: Record<string, number>;
}) {
  const [selected, setSelected] = useState<string>(STAGES[0].id);
  const current = STAGES.find((s) => s.id === selected) ?? STAGES[0];

  return (
    <section className="border border-slate-800/90 rounded-lg bg-[#0c1322] p-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
        <h2 className="text-sm font-semibold text-slate-100">
          Interactive 5-Stage Autonomous Pipeline
        </h2>
        <span className="font-mono text-[11px] text-slate-400">
          Click any stage to inspect its invariant
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
        {STAGES.map((st) => {
          const active = st.id === selected;
          const count = stageCounts[st.id] ?? 0;
          return (
            <button
              key={st.id}
              type="button"
              onClick={() => setSelected(st.id)}
              className={`text-left p-3 rounded-md border transition-colors ${
                active
                  ? 'border-emerald-500/50 bg-emerald-500/10 text-slate-100'
                  : 'border-slate-800 bg-[#090d16] text-slate-400 hover:border-slate-700 hover:text-slate-200'
              }`}
            >
              <p className="font-mono text-[11px] text-emerald-400">{st.label}</p>
              <p className="mt-1 font-mono text-lg font-semibold text-slate-100">{count}</p>
            </button>
          );
        })}
      </div>

      <div className="mt-4 p-4 rounded-md border border-slate-800 bg-[#090d16] grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div>
          <p className="font-mono text-[11px] text-slate-500">OWNING AGENT</p>
          <p className="mt-1 font-mono text-emerald-300">{current.actor}</p>
        </div>
        <div>
          <p className="font-mono text-[11px] text-slate-500">EXECUTION ROLE</p>
          <p className="mt-1 text-slate-300 leading-relaxed">{current.summary}</p>
        </div>
        <div>
          <p className="font-mono text-[11px] text-slate-500">SAFETY INVARIANT</p>
          <p className="mt-1 text-amber-300 leading-relaxed">{current.invariant}</p>
        </div>
      </div>
    </section>
  );
}
