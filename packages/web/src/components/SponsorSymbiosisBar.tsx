import { ArrowsLeftRight } from '@phosphor-icons/react';

export function SponsorSymbiosisBar() {
  const pillars = [
    {
      name: '1. Future AGI Omega',
      role: 'Orchestration, Memory & Proof Kernel',
      detail: 'SubagentSupervisor, Mailbox claim leases, VerifiedTaskTree, RuntimeToolForge, Dreaming & opr-* receipts',
    },
    {
      name: '2. Sonar Tirion CLI',
      role: 'Sandboxed Breaking Upgrade Surgeon',
      detail: 'Headless --format result-json + --resume sessions, 3 hooks, 4 skills, 41 cost-saving strategies',
    },
    {
      name: '3. SonarQube Cloud',
      role: 'Unmodified Quality Gate & Rules',
      detail: 'Independent quality gate check, rule remediation (S2871/S4036/S6505), and live project status API',
    },
  ];

  return (
    <section className="border border-slate-800/90 rounded-lg bg-[#0c1322] p-4">
      <div className="flex items-center gap-2 text-xs font-mono text-slate-400 mb-3">
        <ArrowsLeftRight size={15} className="text-emerald-400" />
        <span>CLOSED-LOOP SPONSOR SYMBIOSIS</span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {pillars.map((p) => (
          <div key={p.name} className="p-3 rounded bg-[#090d16] border border-slate-800/80">
            <p className="font-mono text-xs font-semibold text-emerald-300">{p.name}</p>
            <p className="mt-0.5 text-xs font-medium text-slate-200">{p.role}</p>
            <p className="mt-1 text-[11px] text-slate-400 leading-relaxed">{p.detail}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
