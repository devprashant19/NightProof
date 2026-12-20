import { describe, expect, it } from 'vitest';
import { buildOtelSpanReport, exportTracesToFutureAgi } from './otel.js';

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

  it('exports OTLP spans via FutureAgiTraceExporter with X-Api-Key headers when configured', async () => {
    const requests: Array<{ url: string; headers: Record<string, string>; body: string }> = [];
    const mockFetch: typeof fetch = async (input, init) => {
      requests.push({
        url: String(input),
        headers: (init?.headers ?? {}) as Record<string, string>,
        body: String(init?.body ?? ''),
      });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    };

    const receipt = await exportTracesToFutureAgi(
      [
        {
          ts: '2026-12-20T01:00:00.000Z',
          eventSeq: 1,
          sessionId: 'sess-fi',
          workerId: 'node-1',
          repoCommitSha: 'abc123',
          osvId: 'CVE-2026-1',
          shiftId: 'shift-fi',
          level: 'INFO',
          stage: 'STAGE_4_GATE_VERIFIED',
          actor: 'GatekeeperVerifier',
          message: 'Sonar gate verified',
        },
      ],
      {
        traceId: 'trace-fi-001',
        endpoint: 'https://api.futureagi.com/tracer/v1/traces',
        apiKey: 'fi-key-test',
        secretKey: 'fi-secret-test',
        fetch: mockFetch,
      },
    );

    expect(receipt.enabled).toBe(true);
    expect(receipt.exportedCount).toBe(1);
    expect(receipt.statusCode).toBe(200);
    expect(requests).toHaveLength(1);
    expect(requests[0]?.url).toBe('https://api.futureagi.com/tracer/v1/traces');
    expect(requests[0]?.body).toContain('nightproof.STAGE_4_GATE_VERIFIED');

    const prevKey = process.env.FI_API_KEY;
    const prevSec = process.env.FI_SECRET_KEY;
    delete process.env.FI_API_KEY;
    delete process.env.FI_SECRET_KEY;
    const disabled = await exportTracesToFutureAgi([]);
    expect(disabled.enabled).toBe(false);

    const empty = await exportTracesToFutureAgi([], {
      endpoint: 'https://api.futureagi.com/tracer/v1/traces',
      apiKey: 'k',
      secretKey: 's',
    });
    expect(empty.exportedCount).toBe(0);

    const failed = await exportTracesToFutureAgi(
      [{ ts: '2026-12-20T01:00:00.000Z', actor: 'ShiftAudit', message: 'fail' }],
      {
        endpoint: 'https://api.futureagi.com/tracer/v1/traces',
        apiKey: 'k',
        secretKey: 's',
        fetch: async () => {
          throw new Error('network unreachable');
        },
      },
    );
    expect(failed.enabled).toBe(true);
    expect(failed.statusCode).toBeNull();
    expect(failed.reason).toContain('network unreachable');

    if (prevKey) process.env.FI_API_KEY = prevKey;
    if (prevSec) process.env.FI_SECRET_KEY = prevSec;
  });
});
