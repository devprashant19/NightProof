'use client';

import { useState } from 'react';
import { ArrowsLeftRight, Plugs, PlugsConnected } from '@phosphor-icons/react';

type PillarId = 'omega' | 'tirion' | 'sonarqube';

const PILLARS: Array<{
  id: PillarId;
  name: string;
  role: string;
  detail: string;
  codePath: string;
  ifRemoved: string;
}> = [
  {
    id: 'omega',
    name: '1. Future AGI Omega',
    role: 'Fail-Closed Process Kernel, Memory & Receipts',
    detail:
      'defineHarness(), SubagentSupervisor, Mailbox tenant leases, runVerifiedTaskTree, RuntimeToolForge, @future-agi/omega-memory + opr-* receipts',
    codePath: 'packages/agents/src/commander.ts + harness-os.ts + packages/proof-kernel',
    ifRemoved:
      'HALT (FAIL-CLOSED): No WAL checkpoint orchestration, no producer-lineage-conflict enforcement, no SIGKILL recovery, and zero Wait Nodes.',
  },
  {
    id: 'tirion',
    name: '2. Sonar Tirion CLI',
    role: 'Sandboxed Breaking Upgrade Surgeon',
    detail:
      'Headless tirion --format result-json + --resume sessions, bubblewrap sandbox, 3 Pre/PostToolUse hooks (exit 2), 4 skills, 41 cost strategies, tirion pr watch',
    codePath: 'packages/agents/src/tirion-surgeon.ts + .tirion/hooks.json + .tirion/config.toml',
    ifRemoved:
      'HALT (STAGE 2-3 BLOCKED): Zero worktree remediation patches can run; test-tampering guards & 41-strategy token pruning go offline.',
  },
  {
    id: 'sonarqube',
    name: '3. SonarQube Cloud & Vortex',
    role: 'Unmodified 6-Rule Quality Gate Authority',
    detail:
      'Live SonarCloud project gate (devprashant19_NightProof: 6/6 OK, 83.4% new coverage), Guide/Verify/Solve Vortex scans, and zero weakened rules',
    codePath: 'packages/proof-kernel/src/gatekeeper.ts + packages/proof-kernel/src/kernel.ts + sonar-project.properties',
    ifRemoved:
      'HALT (STAGE 4 DENIED): GatekeeperVerifier refuses OPR-v1 promotion without SonarCloud Quality Gate OK; Draft PR queue locks at zero.',
  },
];

export function SponsorSymbiosisBar({ initialUnplugged = null }: { initialUnplugged?: PillarId | null } = {}) {
  const [unplugged, setUnplugged] = useState<PillarId | null>(initialUnplugged);
  const broken = PILLARS.find((p) => p.id === unplugged) ?? null;

  return (
    <section className="glass p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-mono text-[#7dd3fc]">
          <ArrowsLeftRight size={15} className="text-[#34f5a5]" />
          <span>LOAD-BEARING SPONSOR SYMBIOSIS (UNPLUG TEST)</span>
        </div>
        {broken ? (
          <button
            type="button"
            onClick={() => setUnplugged(null)}
            className="inline-flex items-center gap-1.5 font-mono text-[11px] px-2.5 py-1 rounded-full bg-[rgba(52,245,165,0.14)] text-[#34f5a5] border border-[rgba(52,245,165,0.35)] self-start"
          >
            <PlugsConnected size={13} />
            <span>Reconnect {broken.name.replace(/^\d+\.\s*/, '')}</span>
          </button>
        ) : (
          <span className="font-mono text-[11px] text-[#34f5a5]">
            ALL 3 SPONSOR ENGINES ACTIVE · FAIL-CLOSED WITHOUT ANY ONE
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {PILLARS.map((p) => {
          const isUnplugged = unplugged === p.id;
          return (
            <div
              key={p.id}
              className={`p-4 rounded-xl border transition-colors flex flex-col justify-between gap-3 ${
                isUnplugged
                  ? 'border-[#fb5678] bg-[rgba(251,86,120,0.08)]'
                  : 'border-[rgba(125,211,252,0.16)] bg-[#04070f]/75'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className={`font-mono text-xs font-semibold ${isUnplugged ? 'text-[#fb5678]' : 'text-[#34f5a5]'}`}>
                    {p.name}
                  </p>
                  <span
                    className={`font-mono text-[10px] px-2 py-0.5 rounded-full ${
                      isUnplugged
                        ? 'bg-[rgba(251,86,120,0.2)] text-[#fb5678]'
                        : 'bg-[rgba(52,245,165,0.12)] text-[#6ee7b7]'
                    }`}
                  >
                    {isUnplugged ? 'UNPLUGGED' : 'REQUIRED'}
                  </span>
                </div>
                <p className="mt-1 text-xs font-medium text-[#eef6ff]">{p.role}</p>
                <p className="mt-1.5 text-[11px] text-[#a9c0dc] leading-relaxed">{p.detail}</p>
                <p className="mt-2 font-mono text-[10px] text-[#6f88a8]">{p.codePath}</p>
              </div>

              <button
                type="button"
                onClick={() => setUnplugged(isUnplugged ? null : p.id)}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full border font-mono text-[11px] transition-colors ${
                  isUnplugged
                    ? 'border-[#34f5a5] text-[#34f5a5] hover:bg-[rgba(52,245,165,0.1)]'
                    : 'border-[rgba(251,86,120,0.4)] text-[#fda4af] hover:bg-[rgba(251,86,120,0.1)]'
                }`}
              >
                <Plugs size={13} />
                <span>{isUnplugged ? 'Restore Engine' : 'Test Unplug Impact'}</span>
              </button>
            </div>
          );
        })}
      </div>

      {broken ? (
        <div className="rounded-xl border border-[rgba(251,86,120,0.5)] bg-[rgba(251,86,120,0.1)] px-4 py-3 font-mono text-xs text-[#fecdd3]">
          <strong>FAIL-CLOSED SYSTEM CHECK ({broken.name}):</strong> {broken.ifRemoved}
        </div>
      ) : null}
    </section>
  );
}
