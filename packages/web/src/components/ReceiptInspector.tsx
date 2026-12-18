'use client';

import { useState } from 'react';
import { CaretDown, CaretUp } from '@phosphor-icons/react';

export function ReceiptInspector({
  receipt,
  initialOpen = false,
}: {
  receipt: {
    protocol?: string;
    surface?: string;
    subject?: { id?: string; ref?: string; metadata?: Record<string, unknown> };
    checks?: Array<{ id: string; status: string; assertions: string[] }>;
    integrity?: { algorithm?: string; sha256?: string };
  } | null | undefined;
  initialOpen?: boolean;
}) {
  const [open, setOpen] = useState(initialOpen);
  if (!receipt) return null;

  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 font-mono text-[11px] text-emerald-400 hover:text-emerald-300"
      >
        {open ? <CaretUp size={12} /> : <CaretDown size={12} />}
        <span>{open ? 'Hide Omega Receipt Assertions' : 'Inspect Omega Receipt Assertions'}</span>
      </button>
      {open ? (
        <div className="mt-2 p-3 rounded bg-[#090d16] border border-slate-800 font-mono text-[11px] space-y-2">
          <p className="text-slate-400">
            surface: <span className="text-slate-200">{receipt.surface}</span> · issuer:{' '}
            <span className="text-emerald-300">
              {String(receipt.subject?.metadata?.issuer ?? 'independent-gatekeeper')}
            </span>
          </p>
          {(receipt.checks ?? []).map((c) => (
            <div key={c.id} className="border-t border-slate-800/70 pt-1.5">
              <p className="text-emerald-300">
                [{c.status.toUpperCase()}] {c.id}
              </p>
              <ul className="mt-0.5 text-slate-400 list-disc list-inside">
                {c.assertions.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
