'use client';

import { X } from '@phosphor-icons/react';

export function VexInspectorDrawer({
  doc,
  onClose,
}: {
  doc: { file: string; data: unknown } | null;
  onClose: () => void;
}) {
  if (!doc) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="CycloneDX VEX 1.6 Document Inspector"
    >
      <div className="w-full max-w-2xl bg-[#0b111e] border-l border-slate-800 h-full flex flex-col">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
          <div>
            <p className="font-mono text-xs text-emerald-400">CYCLONEDX VEX 1.6 PROOF</p>
            <p className="font-mono text-sm text-slate-100 mt-0.5">{doc.file}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close VEX inspector"
            className="p-2 rounded border border-slate-700 text-slate-300 hover:text-white hover:bg-slate-800"
          >
            <X size={16} />
          </button>
        </div>
        <pre className="flex-1 overflow-auto p-5 font-mono text-xs text-slate-300 leading-relaxed">
          {JSON.stringify(doc.data, null, 2)}
        </pre>
      </div>
    </div>
  );
}
