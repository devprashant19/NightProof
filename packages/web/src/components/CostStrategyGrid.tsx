'use client';

interface CostStrategyGridProps {
  strategiesActiveCount?: number;
  coreStrategies?: string[];
  savings?: {
    totalUsd?: number;
    savedTokens?: number;
    savingsPct?: number;
  };
}

const ROLE_TIERS = [
  {
    role: 'Scout & AST Pre-Filter',
    model: 'gemini-2.5-flash',
    purpose: 'Fast call-graph slicing & OSV advisory triage before allocating reasoning tokens.',
  },
  {
    role: 'Tirion Surgery & PoR Author',
    model: 'gemini-2.5-pro',
    purpose: 'Multi-file dependency repair inside isolated git worktrees locked to SHA-256 PoR assertions.',
  },
  {
    role: 'Proof Gatekeeper & Debate Judge',
    model: 'llama-3.3-70b-versatile',
    purpose: 'Independent open-weight adjudication across Groq & OpenRouter failover providers.',
  },
] as const;

export function CostStrategyGrid({
  strategiesActiveCount = 41,
  coreStrategies = [],
  savings,
}: CostStrategyGridProps) {
  return (
    <section className="border border-slate-800 rounded-lg bg-[#0c1322] p-5 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-800/80">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">
            Tirion {strategiesActiveCount}-Strategy Token Optimizer & Multi-Model Router
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            AST VEX pruning eliminates dead advisories first; surviving CVEs route to three role-pinned models across Gemini, Groq, and OpenRouter.
          </p>
        </div>
        <div className="font-mono text-xs px-3 py-1.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 self-start">
          {(savings?.savingsPct ?? 0).toFixed(2)}% SAVED ({savings?.savedTokens ?? 0} tokens)
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {ROLE_TIERS.map((tier) => (
          <div key={tier.role} className="p-3.5 rounded border border-slate-800 bg-[#090d16]">
            <p className="text-xs font-medium text-slate-200">{tier.role}</p>
            <p className="mt-1 font-mono text-[11px] text-emerald-300">{tier.model}</p>
            <p className="mt-2 text-xs text-slate-400 leading-relaxed">{tier.purpose}</p>
          </div>
        ))}
      </div>

      {coreStrategies.length > 0 ? (
        <div className="pt-2">
          <p className="font-mono text-[11px] uppercase tracking-wider text-slate-500 mb-2">
            Core Recorded Strategies
          </p>
          <div className="flex flex-wrap gap-2">
            {coreStrategies.map((s) => (
              <span
                key={s}
                className="font-mono text-[11px] px-2.5 py-1 rounded border border-slate-800 bg-[#090d16] text-slate-300"
              >
                {s}
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
