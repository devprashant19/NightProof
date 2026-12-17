import { describe, expect, it } from 'vitest';
import { buildOtelSpanReport } from './otel.js';

describe('buildOtelSpanReport', () => {
  it('converts ShiftLogger JSONL telemetry into W3C OTLP spans with p50/p95 stage latencies', () => {
    const t0 = '2026-12-17T01:00:00.000Z';
    const t1 = '2026-12-17T01:00:00.120Z';
    const t2 = '2026-12-17T01:00:00.420Z';

    const report = buildOtelSpanReport(
      [
        {
          ts: t0,
          eventSeq: 1,
          sessionId: 'sess-1',
          workerId: 'node-1',
          repoCommitSha: 'abc123',
          osvId: 'GHSA-1',
          shiftId: 'shift-otel',
          level: 'INFO',
          stage: 'STAGE_1_MAPPED',
          actor: 'ReachabilityScout',
          message: 'Mapped repo AST',
          data: { durationMs: 120 },
        },
        {
          ts: t1,
          eventSeq: 2,
          sessionId: 'sess-1',
          workerId: 'node-1',
          repoCommitSha: 'abc123',
          osvId: 'GHSA-1',
          shiftId: 'shift-otel',
          level: 'INFO',
          stage: 'STAGE_1_MAPPED',
          actor: 'ReachabilityScout',
          message: 'Exported VEX 1.6',
          data: { durationMs: 300 },
        },
        {
          ts: t2,
          eventSeq: 3,
          sessionId: 'sess-1',
          workerId: 'node-1',
          repoCommitSha: 'abc123',
          osvId: 'GHSA-1',
          shiftId: 'shift-otel',
          level: 'ERROR',
          stage: 'STAGE_3_TIRION_PATCHED',
          actor: 'TirionSurgeon',
          message: 'Timeout triggered saga',
          data: { durationMs: 900 },
        },
      ],
      'trace-test-001',
    );

    expect(report.protocol).toBe('nightproof-otel/v1');
    expect(report.spanCount).toBe(3);
    expect(report.spans[0]?.name).toBe('nightproof.STAGE_1_MAPPED');
    expect(report.spans[2]?.status.code).toBe(2);
    const s1 = report.stageLatencies.find((s) => s.stage === 'STAGE_1_MAPPED');
    expect(s1?.p50Ms).toBe(120);
    expect(s1?.p95Ms).toBe(300);
    expect(s1?.maxMs).toBe(300);
  });
});
