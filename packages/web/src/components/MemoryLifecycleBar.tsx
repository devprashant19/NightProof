'use client';

const MEMORY_LAYERS = [
  {
    layer: '01 / SECRET WRITE GATE',
    title: 'createMemoryWriteGate()',
    detail: 'Inspects every candidate lesson before persistence; GitHub PATs, AWS keys, and PEM headers trigger MEMORY_WRITE_BLOCKED.',
  },
  {
    layer: '02 / BI-TEMPORAL TTL',
    title: 'Temporal Validity + BM25',
    detail: 'Procedural remediation playbooks carry validFrom / validTo windows and importance weights for hybrid recall.',
  },
  {
    layer: '03 / DREAMING ENGINE',
    title: 'Overnight Dream Consolidation',
    detail: 'DreamingEngine runs end-of-shift consolidation (dream_*) to compact repeated remediation episodes into reusable rules.',
  },
] as const;

export function MemoryLifecycleBar() {
  return (
    <section className="border border-slate-800 rounded-lg bg-[#0c1322] p-5">
      <div className="pb-4 border-b border-slate-800/80">
        <h2 className="text-sm font-semibold text-slate-100">
          Governed Memory Safeguards & Consolidation Flow
        </h2>
        <p className="mt-1 text-xs text-slate-400">
          Omega Memory guarantees that autonomous overnight runs learn safe dependency playbooks without leaking credentials across sessions.
        </p>
      </div>

      <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3">
        {MEMORY_LAYERS.map((item) => (
          <div key={item.layer} className="p-3.5 rounded border border-slate-800 bg-[#090d16]">
            <p className="font-mono text-[11px] text-emerald-300">{item.layer}</p>
            <p className="mt-1 text-xs font-medium text-slate-100">{item.title}</p>
            <p className="mt-1.5 text-xs text-slate-400 leading-relaxed">{item.detail}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
