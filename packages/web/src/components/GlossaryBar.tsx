'use client';

import { useState } from 'react';
import { Info, CaretDown, CaretUp } from '@phosphor-icons/react';

const TERMS = [
  {
    term: 'CycloneDX VEX 1.6',
    detail: 'Signed Vulnerability Exploitability eXchange proof declaring unreachable transitive CVEs not_affected.',
  },
  {
    term: 'Red PoR Lock',
    detail: 'Proof-of-Reachability test written before patching; its assertions are SHA-256 locked so agents cannot weaken tests.',
  },
  {
    term: 'opr-* Receipt',
    detail: 'Omega Proof Kernel cryptographic receipt verified independently from the Surgeon lineage and hash-chained in ledger.json.',
  },
  {
    term: 'SQLite WAL + SIGKILL',
    detail: 'Write-Ahead Log + atomic snapshots ensure hard kill -9 mid-shift resumes cleanly with zero repeated stages.',
  },
  {
    term: 'Wait Node (Recipe 35)',
    detail: 'Durable approval pause holding verified Draft PRs until a human or Judge clicks Approve or Reject.',
  },
] as const;

export function GlossaryBar({ initialOpen = false }: { initialOpen?: boolean } = {}) {
  const [open, setOpen] = useState(initialOpen);

  return (
    <div className="border border-slate-800/80 rounded-lg bg-[#0b111e]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-mono text-slate-300 hover:text-emerald-300"
      >
        <span className="inline-flex items-center gap-2">
          <Info size={15} className="text-emerald-400" />
          <span>HOW TO READ THIS CONSOLE (5-SECOND GLOSSARY)</span>
        </span>
        {open ? <CaretUp size={14} /> : <CaretDown size={14} />}
      </button>

      {open ? (
        <div className="px-4 pb-4 pt-2 border-t border-slate-800/80 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          {TERMS.map((t) => (
            <div key={t.term} className="p-2.5 rounded bg-[#090d16] border border-slate-800/80">
              <p className="font-mono text-[11px] font-semibold text-emerald-300">{t.term}</p>
              <p className="mt-1 text-[11px] text-slate-400 leading-relaxed">{t.detail}</p>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
