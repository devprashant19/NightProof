'use client';

import { ArrowSquareOut, CheckCircle, FileCode, ShieldCheck, Timer } from '@phosphor-icons/react';
import { Spotlight } from '@/components/fx';

const PROOF_ARTIFACTS = [
  {
    rule: 'Rule 05 · Quality Gate',
    title: 'SonarQube Cloud Gate Passed (OK)',
    detail: 'All 6 new-code checks green: Reliability 1, Security 1, Coverage 83.2%, Duplication 0.2%, 100% hotspots.',
    href: 'https://sonarcloud.io/summary/new_code?id=devprashant19_NightProof',
    badge: 'GATE OK',
  },
  {
    rule: 'Rule 03 & 04 · Public Repo & CI',
    title: 'GitHub Actions Verification Run #50470527993',
    detail: 'TypeScript build, run-logs audit, native Omega CLI validation, Vitest V8 coverage, and SonarCloud scan on main.',
    href: 'https://github.com/devprashant19/NightProof/actions/runs/50470527993',
    badge: 'CI GREEN',
  },
  {
    rule: 'Rule 06 · 6+ Hr Unattended Run',
    title: '9h 47m Daemon / 15.5h Shift Telemetry (661 Events)',
    detail: 'Systemd nightproof-worker logged 661 JSONL events across Dec 17 09:48Z to Dec 18 01:20Z into SQLite WAL.',
    href: 'https://34.67.249.73.sslip.io/api/judge/verify',
    badge: '661 EVENTS',
  },
  {
    rule: 'Rule 07 & Evidence · ML + OTel',
    title: 'ONNX 387,557 CVE Holdout & Live Spans JSON',
    detail: 'Download static snapshot bundles for held-out 2025-2026 calibration, W3C OTel waterfalls, and CycloneDX VEX 1.6.',
    href: '/snapshot/judge-verify.json',
    badge: 'VERIFIABLE JSON',
  },
] as const;

export function HackathonProofsGallery() {
  return (
    <Spotlight className="glass p-6 space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center pb-5 border-b border-[rgba(125,211,252,0.14)]">
        <div className="lg:col-span-7 space-y-2">
          <div className="inline-flex items-center gap-2 font-mono text-xs text-[#34f5a5] uppercase tracking-wider">
            <ShieldCheck size={16} />
            <span>WeMakeDevs Night Shift · Auditable Submission Proofs</span>
          </div>
          <h2 className="font-display text-2xl font-light uppercase tracking-tight text-[#eef6ff]">
            Verifiable Hackathon Artifacts &amp; Sponsor Architecture
          </h2>
          <p className="text-sm text-[#a9c0dc] leading-relaxed">
            Every claim across NightProof links directly to public SonarCloud reports, live GCP API checkpoints,
            GitHub Actions CI runs, and reproducible local CLI verification scripts—zero staged outputs.
          </p>
          <div className="flex flex-wrap gap-2.5 pt-2 font-mono text-xs">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[rgba(52,245,165,0.12)] text-[#6ee7b7] border border-[rgba(52,245,165,0.3)]">
              <CheckCircle size={14} /> Sonar Tirion Vortex
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[rgba(56,189,248,0.12)] text-[#7dd3fc] border border-[rgba(56,189,248,0.3)]">
              <FileCode size={14} /> Future AGI Omega v1.0.x
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[rgba(56,189,248,0.12)] text-[#a5f3fc] border border-[rgba(56,189,248,0.3)]">
              <Timer size={14} /> 9h 47m Unattended / 15.5h Log Verified
            </span>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-[rgba(125,211,252,0.18)] bg-[#04070f]">
          <img
            src="/visuals/tirion-omega-symbiote.jpg"
            alt="Dual orbital rings bridged by a cyan and emerald optical link representing Sonar Tirion and Future AGI Omega verification"
            className="w-full h-auto object-cover"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {PROOF_ARTIFACTS.map((item) => (
          <a
            key={item.title}
            href={item.href}
            target="_blank"
            rel="noreferrer"
            className="group p-4 rounded-2xl border border-[rgba(125,211,252,0.14)] bg-[#04070f]/75 hover:border-[#38bdf8] transition-colors flex flex-col justify-between gap-3"
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[#38bdf8]">
                  {item.rule}
                </span>
                <span className="font-mono text-[11px] px-2.5 py-0.5 rounded-full bg-[rgba(52,245,165,0.14)] text-[#34f5a5] border border-[rgba(52,245,165,0.3)]">
                  {item.badge}
                </span>
              </div>
              <h3 className="text-sm font-semibold text-[#eef6ff] group-hover:text-[#7dd3fc] transition-colors flex items-center gap-1.5">
                <span>{item.title}</span>
                <ArrowSquareOut size={14} className="shrink-0 opacity-70" />
              </h3>
              <p className="text-xs text-[#a9c0dc] leading-relaxed">{item.detail}</p>
            </div>
          </a>
        ))}
      </div>
    </Spotlight>
  );
}
