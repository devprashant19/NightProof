'use client';

const SURGERY_STEPS = [
  {
    code: '01 / WORKTREE ISOLATION',
    title: 'Zero-Pollutant git worktree',
    detail: 'Each reachable CVE checks out an isolated worktree branch so parallel surgeons never collide.',
  },
  {
    code: '02 / RED POR LOCK',
    title: 'SHA-256 Assertion Hash',
    detail: 'Repro Architect freezes a failing reproduction test; Proof Kernel rejects any patch altering test assertions.',
  },
  {
    code: '03 / VORTEX + FORGE',
    title: 'Sonar Guide / Verify / Solve',
    detail: 'Tirion executes minimal dependency upgrades while RuntimeToolForge synthesizes deterministic codemods.',
  },
  {
    code: '04 / GREEN PROOF',
    title: 'Quality Gate + Draft PR',
    detail: 'Only patches passing SonarCloud, Vitest, and PoR replay emit signed opr-* receipts and Draft PRs.',
  },
] as const;

export function WorktreeDiffPanel() {
  return (
    <section className="border border-slate-800 rounded-lg bg-[#0c1322] p-5">
      <div className="pb-4 border-b border-slate-800/80">
        <h2 className="text-sm font-semibold text-slate-100">
          Deterministic Red-to-Green Worktree Surgery Protocol
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          Agents cannot weaken assertions or merge unverified diffs. Every worktree session enforces immutable Red PoR verification before opening a Draft PR.
        </p>
      </div>

      <div className="mt-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        {SURGERY_STEPS.map((step) => (
          <div key={step.code} className="p-3.5 rounded border border-slate-800 bg-[#090d16]">
            <p className="font-mono text-[11px] text-emerald-300">{step.code}</p>
            <p className="mt-1 text-xs font-medium text-slate-100">{step.title}</p>
            <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">{step.detail}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
