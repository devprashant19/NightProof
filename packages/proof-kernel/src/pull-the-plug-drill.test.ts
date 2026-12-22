import { describe, expect, it } from 'vitest';
import { runEndToEndPullThePlugDrill } from './pull-the-plug-drill.js';

describe('runEndToEndPullThePlugDrill', () => {
  it('survives SIGKILL mid-Stage-3, avoids Stage 1 repeat, and produces 1 PR branch + 2 receipts', async () => {
    const report = await runEndToEndPullThePlugDrill();
    expect(report.verdict).toBe('PASS');
    expect(report.stageAfterRecovery).toBe('STAGE_2_REPRO_RED');
    expect(report.finalStage).toBe('STAGE_5A_PR_WAITING');
    expect(report.stage1Runs).toBe(1);
    expect(report.remoteDraftPrBranches.length).toBe(1);
    expect(report.ledgerTotalEntries).toBe(2);
    expect(report.leakedWorktrees).toBe(0);
  });
});
