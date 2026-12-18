'use client';

import { useState } from 'react';
import { CheckCircle, DownloadSimple, Eye, X } from '@phosphor-icons/react';
import { fetchApi } from '@/lib/api';

const EXPORTS = [
  { label: 'SARIF 2.1.0 Report', path: '/api/sarif', filename: 'nightproof-report.sarif.json' },
  { label: 'CycloneDX VEX 1.6 Bundle', path: '/api/vex/bundle', filename: 'nightproof-vex-bundle.cdx.json' },
  { label: 'Merkle Ledger Proof', path: '/api/ledger/verify', filename: 'nightproof-merkle-verify.json' },
] as const;

export function ComplianceExportBar() {
  const [busyPath, setBusyPath] = useState<string | null>(null);
  const [lastExport, setLastExport] = useState<{
    label: string;
    filename: string;
    bytes: number;
    preview: string;
  } | null>(null);
  const [exportErr, setExportErr] = useState<string | null>(null);

  const handleDownload = async (label: string, path: string, filename: string) => {
    setBusyPath(path);
    setExportErr(null);
    try {
      const payload = await fetchApi<unknown>(path);
      const serialized = JSON.stringify(payload, null, 2);
      const blob = new Blob([serialized], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);
      setLastExport({
        label,
        filename,
        bytes: blob.size,
        preview: serialized.slice(0, 1200) + (serialized.length > 1200 ? '\n... (truncated preview)' : ''),
      });
    } catch (err) {
      setExportErr((err as Error).message);
    } finally {
      setBusyPath(null);
    }
  };

  return (
    <section className="glass p-5 space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[#eef6ff]">
            Machine-Readable Compliance &amp; Merkle Exports
          </h2>
          <p className="text-xs text-[#a9c0dc] mt-0.5">
            Download signed SARIF 2.1.0 findings, aggregated CycloneDX VEX 1.6 bundle, and SHA-256 Merkle root proof.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {EXPORTS.map((exp) => (
            <button
              key={exp.path}
              type="button"
              disabled={busyPath === exp.path}
              onClick={() => void handleDownload(exp.label, exp.path, exp.filename)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[rgba(125,211,252,0.22)] bg-[#04070f]/80 hover:border-[#34f5a5] font-mono text-xs text-[#eef6ff] transition-colors disabled:opacity-50"
            >
              <DownloadSimple size={14} className="text-[#34f5a5]" />
              <span>{busyPath === exp.path ? 'Exporting...' : exp.label}</span>
            </button>
          ))}
        </div>
      </div>

      {exportErr ? (
        <p className="font-mono text-xs text-[#fb5678]">{exportErr}</p>
      ) : null}

      {lastExport ? (
        <div className="rounded-xl border border-[rgba(52,245,165,0.32)] bg-[#04070f]/85 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-mono text-xs text-[#34f5a5]">
              <CheckCircle size={15} weight="fill" />
              <span>
                Downloaded {lastExport.filename} ({lastExport.bytes.toLocaleString()} bytes) ·{' '}
                <Eye size={13} className="inline" /> Live Payload Preview
              </span>
            </span>
            <button
              type="button"
              onClick={() => setLastExport(null)}
              aria-label="Close export preview"
              className="p-1 rounded border border-[rgba(125,211,252,0.2)] text-[#a9c0dc] hover:text-white"
            >
              <X size={13} />
            </button>
          </div>
          <pre className="max-h-48 overflow-auto font-mono text-[11px] text-[#bae6fd] leading-relaxed">
            {lastExport.preview}
          </pre>
        </div>
      ) : null}
    </section>
  );
}
