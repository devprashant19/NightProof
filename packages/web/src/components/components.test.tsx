import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import ApprovalsPage from '../app/approvals/page.js';
import GovernancePage from '../app/governance/page.js';
import MemoryPage from '../app/memory/page.js';
import MlCalibrationPage from '../app/ml/page.js';
import OtelScaleTelemetryPage from '../app/telemetry/page.js';
import ReachabilityPage from '../app/reachability/page.js';
import ResiliencePage from '../app/resilience/page.js';
import SurgeryPage from '../app/surgery/page.js';
import { BenchmarkScorecard } from './BenchmarkScorecard.js';
import { BlastRadiusBreakdown } from './BlastRadiusBreakdown.js';
import { ComplianceExportBar } from './ComplianceExportBar.js';
import { CostStrategyGrid } from './CostStrategyGrid.js';
import { CrashRecoveryTimeline } from './CrashRecoveryTimeline.js';
import { GlossaryBar } from './GlossaryBar.js';
import { JudgeReadinessView, type JudgeVerifyStripPayload } from './JudgeReadinessStrip.js';
import { MemoryLifecycleBar } from './MemoryLifecycleBar.js';
import { MlDashboardView, type MlPayload } from './MlDashboardView.js';
import { EmptyBanner, ErrorBanner, PageHeader, TelemetrySkeleton } from './PageState.js';
import { PipelineDiagram } from './PipelineDiagram.js';
import { ReceiptInspector } from './ReceiptInspector.js';
import { ReachabilityFunnel } from './ReachabilityFunnel.js';
import { SeverityBreakdownBar } from './SeverityBreakdownBar.js';
import { SnapshotModeBanner } from './SnapshotModeBanner.js';
import { SponsorSymbiosisBar } from './SponsorSymbiosisBar.js';
import { TelemetryDashboardView, type TelemetrySpansPayload } from './TelemetryDashboardView.js';
import { VexInspectorDrawer } from './VexInspectorDrawer.js';
import { WaitNodeFlow } from './WaitNodeFlow.js';
import { WorktreeDiffPanel } from './WorktreeDiffPanel.js';

describe('NightProof Mission Control UI Components', () => {
  it('renders explanatory panels and states cleanly to semantic HTML without emojis', () => {
    const htmlBlocks = [
      renderToStaticMarkup(<GlossaryBar />),
      renderToStaticMarkup(<SponsorSymbiosisBar />),
      renderToStaticMarkup(<PipelineDiagram stageCounts={{ STAGE_1_MAPPED: 4 }} />),
      renderToStaticMarkup(
        <ReachabilityFunnel
          totalAlerts={80}
          unreachableSilenced={59}
          reachableOrEscalated={21}
          draftPrsReady={4}
          quarantinedCount={0}
        />,
      ),
      renderToStaticMarkup(<BlastRadiusBreakdown />),
      renderToStaticMarkup(<BenchmarkScorecard />),
      renderToStaticMarkup(<ComplianceExportBar />),
      renderToStaticMarkup(
        <SeverityBreakdownBar
          byRepo={[{ repo: 'devprashant19/demo', total: 20, silenced: 15, patched: 2 }]}
          noiseReductionPct={75.0}
        />,
      ),
      renderToStaticMarkup(
        <CostStrategyGrid
          strategiesActiveCount={41}
          coreStrategies={['vex-ast-pruning']}
          savings={{ totalUsd: 0.01, savedTokens: 1200, savingsPct: 31.2 }}
        />,
      ),
      renderToStaticMarkup(<WorktreeDiffPanel />),
      renderToStaticMarkup(<CrashRecoveryTimeline />),
      renderToStaticMarkup(<MemoryLifecycleBar />),
      renderToStaticMarkup(<WaitNodeFlow />),
      renderToStaticMarkup(<SnapshotModeBanner />),
      renderToStaticMarkup(
        <ReceiptInspector
          receipt={{
            protocol: 'opr/v1',
            surface: 'git-diff',
            subject: { id: 'job-1', metadata: { issuer: 'gatekeeper-groq' } },
            checks: [{ id: 'por', status: 'passed', assertions: ['sha256 match'] }],
          }}
        />,
      ),
      renderToStaticMarkup(<VexInspectorDrawer doc={{ file: 'demo.cdx.json', data: { ok: true } }} onClose={() => {}} />),
      renderToStaticMarkup(<VexInspectorDrawer doc={null} onClose={() => {}} />),
      renderToStaticMarkup(<PageHeader eyebrow="Test" title="Title" subtitle="Subtitle" right={<span>OK</span>} />),
      renderToStaticMarkup(<TelemetrySkeleton />),
      renderToStaticMarkup(<ErrorBanner message="offline" />),
      renderToStaticMarkup(<EmptyBanner title="Empty" command="npm run shift:run" />),
      renderToStaticMarkup(<ApprovalsPage />),
      renderToStaticMarkup(<GovernancePage />),
      renderToStaticMarkup(<MemoryPage />),
      renderToStaticMarkup(<MlCalibrationPage />),
      renderToStaticMarkup(<OtelScaleTelemetryPage />),
      renderToStaticMarkup(<ReachabilityPage />),
      renderToStaticMarkup(<ResiliencePage />),
      renderToStaticMarkup(<SurgeryPage />),
      renderToStaticMarkup(
        <MlDashboardView
          data={JSON.parse(
            readFileSync(join(process.cwd(), 'packages', 'web', 'public', 'snapshot', 'ml.json'), 'utf8'),
          ) as MlPayload}
          error={null}
        />,
      ),
      renderToStaticMarkup(
        <MlDashboardView
          data={{ available: false, manifestGeneratedAt: null, datasetsManifest: [], evalReport: null, jobPredictions: [] }}
          error={null}
        />,
      ),
      renderToStaticMarkup(
        <TelemetryDashboardView
          data={JSON.parse(
            readFileSync(join(process.cwd(), 'packages', 'web', 'public', 'snapshot', 'telemetry-spans.json'), 'utf8'),
          ) as TelemetrySpansPayload}
          error={null}
        />,
      ),
      renderToStaticMarkup(<TelemetryDashboardView data={null} error="offline" />),
      renderToStaticMarkup(
        <JudgeReadinessView
          payload={JSON.parse(
            readFileSync(join(process.cwd(), 'packages', 'web', 'public', 'snapshot', 'judge-verify.json'), 'utf8'),
          ) as JudgeVerifyStripPayload}
        />,
      ),
      renderToStaticMarkup(<JudgeReadinessView payload={null} />),
    ];

    const combined = htmlBlocks.join('\n');
    expect(combined).toContain('Alert-Fatigue Reduction Funnel');
    expect(combined).toContain('Tirion 41-Strategy Token Optimizer');
    expect(combined).toContain('Deterministic Red-to-Green Worktree Surgery Protocol');
    expect(combined).toContain('Pull-the-Plug Survival Protocol');
    expect(combined).toContain('Human-in-the-Loop Morning Sign-Off Architecture');
    expect(combined).toContain('Machine-Readable Compliance &amp; Merkle Exports');
    expect(combined).toContain('CYCLONEDX VEX 1.6 PROOF');
    expect(combined).toContain('Inspect Omega Receipt Assertions');
    expect(/[\u{1F300}-\u{1FAFF}]/u.test(combined)).toBe(false);
  });
});
