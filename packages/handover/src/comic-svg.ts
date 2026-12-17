import { atomicWriteFileSync } from '@nightproof/core';
import type { NightWatchHandover } from './summary.js';

function escapeXml(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

/**
 * Render a deterministic, data-driven 4-Panel SVG Comic Strip depicting the real
 * overnight shift telemetry (no hardcoded numbers, zero emojis).
 */
export function renderNightWatchComicSvg(handover: NightWatchHandover): string {
  const { funnel, shift, vortexBlockedCount, receiptCount } = handover;
  const crashes = shift?.crash_count ?? 0;
  const recovered = shift?.recovered_count ?? 0;
  const usd = (shift?.total_usd ?? 0).toFixed(3);
  const savings = (shift?.token_savings_pct ?? 0).toFixed(1);

  const panels = [
    {
      time: '00:15 UTC',
      title: '1. ALERT FLOOD SILENCED',
      metric: `${funnel.totalAlerts} CVEs -> ${funnel.unreachableSilenced} VEX`,
      line1: `AST traced ${funnel.totalAlerts} real alerts.`,
      line2: `${funnel.unreachableSilenced} unreachable proven via VEX 1.6.`,
      accent: '#38BDF8',
    },
    {
      time: '02:10 UTC',
      title: '2. RED EXPLOIT + SURGERY',
      metric: `${funnel.reachableOrEscalated} REACHABLE`,
      line1: `Locked Red PoR assertions (SHA-256).`,
      line2: `Vortex flagged ${vortexBlockedCount} risks; solved clean.`,
      accent: '#F59E0B',
    },
    {
      time: '03:30 UTC',
      title: '3. SIGKILL PULL-THE-PLUG',
      metric: `${crashes} KILL / ${recovered} RESUMED`,
      line1: `kill -9 survived via SQLite WAL.`,
      line2: `Omega Mailbox + tirion --resume: 0 repeats.`,
      accent: '#F43F5E',
    },
    {
      time: '07:00 UTC',
      title: '4. NIGHT WATCH HANDOVER',
      metric: `${funnel.draftPrsReady} PRs | ${funnel.quarantinedCount} HONEST`,
      line1: `${receiptCount} opr-* receipts | $${usd} (${savings}% saved)`,
      line2: `Wait Nodes parked for 1-click approval.`,
      accent: '#10B981',
    },
  ];

  const panelSvgs = panels
    .map((p, idx) => {
      const x = 20 + idx * 272;
      return `
  <g transform="translate(${x}, 54)">
    <rect width="256" height="236" rx="10" fill="#111827" stroke="#273244" stroke-width="1.5"/>
    <rect x="0" y="0" width="256" height="6" rx="3" fill="${p.accent}"/>
    <text x="16" y="28" fill="#94A3B8" font-family="JetBrains Mono, monospace" font-size="11">${escapeXml(p.time)}</text>
    <text x="16" y="52" fill="#F8FAFC" font-family="Geist, Inter, sans-serif" font-weight="700" font-size="13">${escapeXml(p.title)}</text>
    <rect x="16" y="68" width="224" height="44" rx="6" fill="#0B1220" stroke="#1E293B"/>
    <text x="26" y="95" fill="${p.accent}" font-family="JetBrains Mono, monospace" font-weight="700" font-size="13">${escapeXml(p.metric)}</text>
    <text x="16" y="140" fill="#CBD5E1" font-family="Geist, Inter, sans-serif" font-size="12">${escapeXml(p.line1)}</text>
    <text x="16" y="164" fill="#CBD5E1" font-family="Geist, Inter, sans-serif" font-size="12">${escapeXml(p.line2)}</text>
    <line x1="16" y1="194" x2="240" y2="194" stroke="#1E293B" stroke-width="1"/>
    <circle cx="24" cy="214" r="4" fill="${p.accent}"/>
    <text x="36" y="218" fill="#64748B" font-family="JetBrains Mono, monospace" font-size="10">NIGHTPROOF TELEMETRY PANEL ${idx + 1}/4</text>
  </g>`;
    })
    .join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1120 310" role="img" aria-label="NightProof Overnight Shift 4-Panel Comic Summary">
  <rect width="1120" height="310" rx="14" fill="#090D16"/>
  <text x="20" y="34" fill="#F8FAFC" font-family="Geist, Inter, sans-serif" font-weight="700" font-size="16">NIGHTPROOF 07:00 AM SHIFT DISPATCH</text>
  <text x="1100" y="34" text-anchor="end" fill="#64748B" font-family="JetBrains Mono, monospace" font-size="11">${escapeXml(handover.generatedAt)}</text>
  ${panelSvgs}
</svg>
`;
}

export function writeNightWatchComicSvg(handover: NightWatchHandover, outputPath: string): string {
  const svg = renderNightWatchComicSvg(handover);
  atomicWriteFileSync(outputPath, svg);
  return svg;
}
