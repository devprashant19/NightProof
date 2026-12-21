import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import gsap from 'gsap';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { buildMorphSwarmBuffers, fibonacciSphere, hash3, PROCEDURAL_TURB_GLSL } from '../story/gl/geometry.js';
import { blockSlideUp, cornerFlyIn, fadeOut, glTo, revealIn } from '../story/engine/helpers.js';
import { GL_DEFAULTS } from '../story/engine/types.js';
import { clamp01, easeBack, easeInOutQuint, easeOutExpo, segment, staggerDelay } from '../lib/motion.js';
import { Shell } from './Shell.js';

let mockPathname = '/command';
vi.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
}));
import ApprovalsPage from '../app/approvals/page.js';
import CommandPage from '../app/command/page.js';
import GovernancePage from '../app/governance/page.js';
import HandoverPage from '../app/handover/page.js';
import MemoryPage from '../app/memory/page.js';
import MlCalibrationPage from '../app/ml/page.js';
import HomePage from '../app/page.js';
import OtelScaleTelemetryPage from '../app/telemetry/page.js';
import ReachabilityPage from '../app/reachability/page.js';
import ResiliencePage from '../app/resilience/page.js';
import SurgeryPage from '../app/surgery/page.js';
import { AudioVisualizer, CountUp, Odometer, Preloader, PowerOn, SceneSweep, ScoreRing, Sparkline, Spotlight } from './fx/index.js';
import {
  AstCallGraphFlow,
  CalibrationCurveChart,
  HackathonProofsGallery,
  OtelWaterfallChart,
  ShiftContinuityChart,
} from './charts/index.js';
import { BenchmarkScorecard } from './BenchmarkScorecard.js';
import { BlastRadiusBreakdown } from './BlastRadiusBreakdown.js';
import { CommandCenterContent } from './CommandCenterView.js';
import { ComplianceExportBar } from './ComplianceExportBar.js';
import { CostStrategyGrid } from './CostStrategyGrid.js';
import { CrashRecoveryTimeline } from './CrashRecoveryTimeline.js';
import { GlossaryBar } from './GlossaryBar.js';
import { JudgeReadinessView, type JudgeVerifyStripPayload } from './JudgeReadinessStrip.js';
import { MemoryLifecycleBar } from './MemoryLifecycleBar.js';
import { MlDashboardView, type MlPayload } from './MlDashboardView.js';
import { NightProofMark } from './NightProofMark.js';
import { StoryChrome } from '../story/StoryChrome.js';
import { SCENES } from '../story/scenes/index.js';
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
      renderToStaticMarkup(<CommandPage />),
      renderToStaticMarkup(<GovernancePage />),
      renderToStaticMarkup(<HandoverPage />),
      renderToStaticMarkup(<HomePage />),
      renderToStaticMarkup(<MemoryPage />),
      renderToStaticMarkup(<MlCalibrationPage />),
      renderToStaticMarkup(<OtelScaleTelemetryPage />),
      renderToStaticMarkup(<ReachabilityPage />),
      renderToStaticMarkup(<ResiliencePage />),
      renderToStaticMarkup(<SurgeryPage />),
      renderToStaticMarkup(<Preloader />),
      renderToStaticMarkup(<HackathonProofsGallery />),
      renderToStaticMarkup(<AstCallGraphFlow totalAlerts={80} silencedCount={43} reachableCount={37} />),
      renderToStaticMarkup(
        <CalibrationCurveChart
          bins={[
            { binLow: 0, binHigh: 0.2, count: 100, meanPredicted: 0.1, empiricalRate: 0.09 },
            { binLow: 0.2, binHigh: 0.4, count: 50, meanPredicted: 0.3, empiricalRate: 0.31 },
          ]}
        />,
      ),
      renderToStaticMarkup(<CalibrationCurveChart bins={[]} />),
      renderToStaticMarkup(
        <OtelWaterfallChart
          stageLatencies={[{ stage: 'STAGE_1_MAPPED', count: 12, p50Ms: 120, p95Ms: 240, maxMs: 360 }]}
        />,
      ),
      renderToStaticMarkup(<OtelWaterfallChart stageLatencies={[]} />),
      renderToStaticMarkup(<ShiftContinuityChart crashes={1} recovered={1} status="completed" />),
      renderToStaticMarkup(<NightProofMark size={32} spin={45} />),
      renderToStaticMarkup(
        <StoryChrome
          api={{ progress: 0.42, activeScene: 2, reducedMotion: false, jumpTo: () => {} }}
          scenes={SCENES}
        />,
      ),
      renderToStaticMarkup(
        <Spotlight className="glass p-4">
          <Odometer value={80} from={0} />
          <CountUp value={73.8} decimals={1} suffix="%" />
          <ScoreRing value={74} label="CUT" tone="cyan" />
          <Sparkline points={[1, 4, 2, 7, 9]} />
          <AudioVisualizer audioRef={{ current: null }} active />
          <SceneSweep />
          <PowerOn id="test-power">
            <span>Ready</span>
          </PowerOn>
        </Spotlight>,
      ),
      renderToStaticMarkup(
        <CommandCenterContent
          data={{
            handover: {
              shift: {
                shift_id: 'shift-1',
                status: 'RUNNING',
                crash_count: 1,
                recovered_count: 1,
                total_usd: 0.04,
                max_run_usd: 8,
                token_savings_pct: 31.2,
              },
              funnel: {
                totalAlerts: 80,
                unreachableSilenced: 59,
                reachableOrEscalated: 21,
                draftPrsReady: 4,
                quarantinedCount: 0,
              },
              receiptCount: 8,
            },
            ledgerSummary: { valid: true, totalEntries: 8, reason: 'ok' },
            events: [
              {
                event_id: 'ev-1',
                job_id: 'job-1',
                kind: 'STAGE_4_GATE_VERIFIED',
                actor: 'gatekeeper-groq',
                entry_hash: 'abcdef1234567890',
                created_at: '2026-12-18T00:00:00Z',
              },
            ],
          }}
          sseLive
          error={null}
        />,
      ),
      renderToStaticMarkup(<CommandCenterContent data={null} sseLive={false} error="offline" />),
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
    expect(combined).toContain('Sleep on it.');
    expect(combined).toContain('Patches are claims');
    expect(combined).toContain('03 GATEKEEPER');
    expect(combined).toContain('Where Tirion meets Omega');
    expect(combined).toContain('NightProof Command Center');
    expect(combined).toContain('SonarQube Cloud Gate Passed');
    expect(combined).toContain('Isotonic Probability Calibration');
    expect(combined).toContain('W3C OTLP Latency Waterfall');
    expect(combined).toContain('SQLite WAL Atomic Recovery Sawtooth');
    expect(/[\u{1F300}-\u{1FAFF}]/u.test(combined)).toBe(false);
  });

  it('exercises Shell, WebGL morph geometry, motion helpers, and all Story timeline builders', () => {
    mockPathname = '/';
    const storyShellHtml = renderToStaticMarkup(
      <Shell>
        <div>StoryBody</div>
      </Shell>,
    );
    expect(storyShellHtml).toBe('<div>StoryBody</div>');

    mockPathname = '/command';
    const consoleShellHtml = renderToStaticMarkup(
      <Shell>
        <div>ConsoleBody</div>
      </Shell>,
    );
    expect(consoleShellHtml).toContain('NightProof');
    expect(consoleShellHtml).toContain('Command');
    expect(consoleShellHtml).toContain('ConsoleBody');

    const { pos, aRing, aGalaxy, aVortex, aSeed } = buildMorphSwarmBuffers(16, (idx) =>
      fibonacciSphere(idx, 16, 1.25),
    );
    expect(pos).toHaveLength(48);
    expect(aRing).toHaveLength(48);
    expect(aGalaxy).toHaveLength(48);
    expect(aVortex).toHaveLength(48);
    expect(aSeed).toHaveLength(16);
    expect(hash3(1)).toBeGreaterThanOrEqual(0);
    expect(hash3(1)).toBeLessThan(1);
    expect(PROCEDURAL_TURB_GLSL).toContain('npNoise');

    expect(staggerDelay(20, 0.1)).toBeCloseTo(0.34, 5);
    expect(clamp01(2)).toBe(1);
    expect(clamp01(-1)).toBe(0);
    expect(segment(0.5, 0, 1)).toBe(0.5);
    expect(easeOutExpo(0.5)).toBeGreaterThan(0.9);
    expect(easeOutExpo(1)).toBe(1);
    expect(easeInOutQuint(0.25)).toBeLessThan(0.1);
    expect(easeInOutQuint(0.75)).toBeGreaterThan(0.9);
    expect(easeBack(0.5)).toBeGreaterThan(1);
    expect(easeBack(1)).toBeCloseTo(1, 5);

    const tl = gsap.timeline({ paused: true });
    const dummyTargets = [
      { autoAlpha: 1, y: 0, x: 0, scale: 1, style: {}, attr: { width: 0 } },
      { autoAlpha: 1, y: 0, x: 0, scale: 1, style: {}, attr: { width: 0 } },
      { autoAlpha: 1, y: 0, x: 0, scale: 1, style: {}, attr: { width: 0 } },
    ] as unknown as Element[];
    const gl = { ...GL_DEFAULTS };

    revealIn(tl, dummyTargets, 0);
    cornerFlyIn(tl, dummyTargets, 0.1);
    blockSlideUp(tl, dummyTargets, 0.2);
    fadeOut(tl, dummyTargets, 0.3);
    glTo(tl, gl, { scatter: 1 }, 0, 0.2);

    let at = 0;
    for (const sc of SCENES) {
      sc.build({ tl, at, len: sc.length, q: () => dummyTargets, gl });
      at += sc.length;
    }
    expect(tl.duration()).toBeGreaterThan(5);
  });
});
