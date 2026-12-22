import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  usePathname: () => '/surgery',
}));

import { BenchmarkScorecard, type BenchmarkPayload } from './BenchmarkScorecard.js';
import { GlossaryBar } from './GlossaryBar.js';
import { HandoverView, type HandoverPayload } from './HandoverView.js';
import { MlDashboardView, type AblationPayload, type MlPayload } from './MlDashboardView.js';
import { ReachabilityView, type ReachabilityMetrics, type ReachabilityPayload } from './ReachabilityView.js';
import { ReceiptInspector } from './ReceiptInspector.js';
import { SponsorSymbiosisBar } from './SponsorSymbiosisBar.js';
import { SurgeryView, type SurgeryPayload } from './SurgeryView.js';
import { VexInspectorDrawer } from './VexInspectorDrawer.js';
import { buildApiProxyRewrites, resolveApiProxyOrigin } from '../lib/api.js';
import ProofsPage from '../app/proofs/page.js';
import ApprovalsPage from '../app/approvals/page.js';
import GovernancePage from '../app/governance/page.js';
import MemoryPage from '../app/memory/page.js';
import ResiliencePage from '../app/resilience/page.js';

function loadSnap<T>(name: string): T {
  const fullPath = join(process.cwd(), 'packages', 'web', 'public', 'snapshot', name);
  return JSON.parse(readFileSync(fullPath, 'utf8')) as T;
}

describe('NightProof Extracted Page Views & Interactive Controls', () => {
  it('renders SurgeryView across loading, error, empty, and expanded diff states', () => {
    const surgeryData = loadSnap<SurgeryPayload>('surgery.json');
    const firstJobId = surgeryData.jobs[0]?.job_id ?? 'job-1';

    const loadingHtml = renderToStaticMarkup(<SurgeryView data={null} error={null} />);
    const errorHtml = renderToStaticMarkup(<SurgeryView data={null} error="API timeout" />);
    const emptyHtml = renderToStaticMarkup(
      <SurgeryView data={{ jobs: [], vortexAudits: [], forgedTools: [], replayDiffs: [] }} error={null} />,
    );
    const expandedHtml = renderToStaticMarkup(
      <SurgeryView data={surgeryData} error={null} initialExpandedJobId={firstJobId} />,
    );

    expect(loadingHtml).toContain('Tirion Surgery Workbench');
    expect(errorHtml).toContain('API timeout');
    expect(emptyHtml).toContain('No reachable CVE surgery jobs recorded yet');
    expect(expandedHtml).toContain('Worktree Branch:');
    expect(expandedHtml).toContain('0 test assertions weakened');
  });

  it('renders ReachabilityView across ALL, REACHABLE, UNREACHABLE, empty, and VEX drawer states', () => {
    const reachData = loadSnap<ReachabilityPayload>('reachability.json');
    const metricsData = loadSnap<ReachabilityMetrics>('metrics.json');

    const allHtml = renderToStaticMarkup(
      <ReachabilityView data={reachData} metrics={metricsData} error={null} initialFilter="ALL" />,
    );
    const reachableHtml = renderToStaticMarkup(
      <ReachabilityView data={reachData} metrics={metricsData} error={null} initialFilter="REACHABLE" />,
    );
    const unreachableHtml = renderToStaticMarkup(
      <ReachabilityView data={reachData} metrics={null} error={null} initialFilter="UNREACHABLE" />,
    );
    const emptyHtml = renderToStaticMarkup(
      <ReachabilityView
        data={{ jobs: [], debates: [], vexDocs: [] }}
        metrics={null}
        error={null}
        initialFilter="ALL"
      />,
    );
    const errorHtml = renderToStaticMarkup(<ReachabilityView data={null} metrics={null} error="Reachability error" />);

    expect(allHtml).toContain('ACTIVE FILTER: ALL');
    expect(reachableHtml).toContain('ACTIVE FILTER: REACHABLE');
    expect(unreachableHtml).toContain('ACTIVE FILTER: UNREACHABLE');
    expect(emptyHtml).toContain('No CVE reachability records match this filter');
    expect(errorHtml).toContain('Reachability error');

    const firstVex = reachData.vexDocs[0];
    const drawerOpen = renderToStaticMarkup(<VexInspectorDrawer doc={firstVex} onClose={() => undefined} />);
    const drawerClosed = renderToStaticMarkup(<VexInspectorDrawer doc={null} onClose={() => undefined} />);
    expect(drawerOpen).toContain('CYCLONEDX VEX 1.6');
    expect(drawerClosed).toBe('');
  });

  it('renders HandoverView across loaded, expanded Draft PR diff, error, and empty states', () => {
    const handoverData = loadSnap<HandoverPayload>('handover.json');
    const firstPrId = handoverData.greenPrs[0]?.jobId ?? null;

    const loadedHtml = renderToStaticMarkup(
      <HandoverView data={handoverData} source="snapshot" error={null} initialExpandedPr={firstPrId} />,
    );
    const emptyHtml = renderToStaticMarkup(
      <HandoverView
        data={{
          ...handoverData,
          greenPrs: [],
          hallOfShame: [],
          audioUrl: '/api/handover/audio',
          comicUrl: '/api/handover/comic',
        }}
        error={null}
      />,
    );
    const errorHtml = renderToStaticMarkup(<HandoverView data={null} error="Handover unavailable" />);

    expect(loadedHtml).toContain('Morning Engineering Handover');
    expect(loadedHtml).toContain('RECORDED');
    expect(loadedHtml).toContain('Across recorded jobs');
    expect(emptyHtml).toContain('No pending reviews listed');
    expect(loadedHtml).toContain('Inspect receipts');
    if (firstPrId) {
      expect(loadedHtml).toContain('proposed package:');
    }
    expect(emptyHtml).toContain('No verified Draft PRs parked yet');
    expect(emptyHtml).toContain('Zero quarantined jobs in this report');
    expect(errorHtml).toContain('Handover unavailable');
  });

  it('renders BenchmarkScorecard, GlossaryBar, and ReceiptInspector in expanded states', () => {
    const bench = loadSnap<BenchmarkPayload>('benchmark.json');
    const cardVerified = renderToStaticMarkup(<BenchmarkScorecard initialCard={{ ...bench, ledgerValid: true }} />);
    const cardPending = renderToStaticMarkup(<BenchmarkScorecard initialCard={{ ...bench, ledgerValid: false }} />);
    const glossaryOpen = renderToStaticMarkup(<GlossaryBar initialOpen />);
    const receiptOpen = renderToStaticMarkup(
      <ReceiptInspector
        initialOpen
        receipt={{
          protocol: 'omega-proof-v1',
          surface: 'sonarqube-cloud',
          subject: { id: 'job-1', ref: 'main', metadata: { issuer: 'sonar-ci' } },
          checks: [{ id: 'quality-gate', status: 'passed', assertions: ['bugs=0', 'coverage>=80'] }],
          integrity: { algorithm: 'sha256', sha256: 'abc123def456' },
        }}
      />,
    );

    expect(cardVerified).toContain('MERKLE CHAIN VERIFIED');
    expect(cardPending).toContain('LEDGER PENDING');
    expect(glossaryOpen).toContain('Wait Node (Recipe 35)');
    expect(receiptOpen).toContain('Hide Omega Receipt Assertions');
    expect(receiptOpen).toContain('coverage&gt;=80');

    const sponsorAll = renderToStaticMarkup(<SponsorSymbiosisBar />);
    const sponsorOmegaOff = renderToStaticMarkup(<SponsorSymbiosisBar initialUnplugged="omega" />);
    const sponsorTirionOff = renderToStaticMarkup(<SponsorSymbiosisBar initialUnplugged="tirion" />);
    const sponsorSonarOff = renderToStaticMarkup(<SponsorSymbiosisBar initialUnplugged="sonarqube" />);
    expect(sponsorAll).toContain('ALL 3 SPONSOR ENGINES ACTIVE');
    expect(sponsorOmegaOff).toContain('FAIL-CLOSED SYSTEM CHECK');
    expect(sponsorTirionOff).toContain('STAGE 2-3 BLOCKED');
    expect(sponsorSonarOff).toContain('STAGE 4 DENIED');

    const proofsHtml = renderToStaticMarkup(<ProofsPage />);
    const approvalsHtml = renderToStaticMarkup(<ApprovalsPage />);
    const governanceHtml = renderToStaticMarkup(<GovernancePage />);
    const memoryHtml = renderToStaticMarkup(<MemoryPage />);
    const resilienceHtml = renderToStaticMarkup(<ResiliencePage />);
    expect(proofsHtml).toContain('Cryptographic Proof');
    expect(approvalsHtml).toContain('Wait Node');
    expect(governanceHtml).toContain('Capability Matrix');
    expect(memoryHtml).toContain('omega-memory');
    expect(resilienceHtml).toContain('Crash Recovery');

    const mlData = loadSnap<MlPayload>('ml.json');
    const ablationData = loadSnap<AblationPayload>('ablation.json');
    const mlHtml = renderToStaticMarkup(<MlDashboardView data={mlData} ablation={ablationData} error={null} />);
    expect(mlHtml).toContain('3-Arm Empirical Ablation');
    expect(mlHtml).toContain('Arm-C:nightproof-full-crew');
  });

  it('resolves Next.js API proxy rewrites cleanly without trailing slashes', async () => {
    expect(resolveApiProxyOrigin({})).toBe('https://34.67.249.73.sslip.io');
    expect(resolveApiProxyOrigin({ NEXT_PUBLIC_API_URL: 'https://api.example.com/' })).toBe(
      'https://api.example.com',
    );
    expect(
      resolveApiProxyOrigin({
        NIGHTPROOF_API_PROXY_ORIGIN: 'https://proxy.example.com/',
        NEXT_PUBLIC_API_URL: 'https://api.example.com/',
      }),
    ).toBe('https://proxy.example.com');

    const rules = buildApiProxyRewrites({});
    expect(rules).toEqual([
      { source: '/api/:path*', destination: 'https://34.67.249.73.sslip.io/api/:path*' },
      { source: '/metrics', destination: 'https://34.67.249.73.sslip.io/metrics' },
    ]);
  });
});
