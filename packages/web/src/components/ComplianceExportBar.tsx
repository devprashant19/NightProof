'use client';

import { DownloadSimple } from '@phosphor-icons/react';
import { fetchApi } from '@/lib/api';

const EXPORTS = [
  { label: 'SARIF 2.1.0 Report', path: '/api/sarif', filename: 'nightproof-report.sarif.json' },
  { label: 'CycloneDX VEX 1.6 Bundle', path: '/api/vex/bundle', filename: 'nightproof-vex-bundle.cdx.json' },
  { label: 'Merkle Ledger Proof', path: '/api/ledger/verify', filename: 'nightproof-merkle-verify.json' },
] as const;

export function ComplianceExportBar() {
  const handleDownload = async (path: string, filename: string) => {
    const payload = await fetchApi<unknown>(path);
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="border border-slate-800 rounded-lg bg-[#0c1322] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
      <div>
        <h2 className="text-sm font-semibold text-slate-100">
          Machine-Readable Compliance & Merkle Exports
        </h2>
        <p className="text-xs text-slate-400 mt-0.5">
          Download signed SARIF 2.1.0 findings, aggregated CycloneDX VEX 1.6 bundle, and SHA-256 Merkle root proof.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {EXPORTS.map((exp) => (
          <button
            key={exp.path}
            type="button"
            onClick={() => void handleDownload(exp.path, exp.filename)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded border border-slate-700 bg-[#090d16] hover:border-emerald-500/60 font-mono text-xs text-slate-200"
          >
            <DownloadSimple size={14} className="text-emerald-400" />
            <span>{exp.label}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
