import { toOtelSpans, type OtlpSpan, type TraceEvent } from '@future-agi/omega-core';
import type { ShiftLogEntry } from './jsonl.js';

export interface StageLatencyStats {
  stage: string;
  count: number;
  p50Ms: number;
  p95Ms: number;
  maxMs: number;
}

export interface NightProofOtelReport {
  protocol: 'nightproof-otel/v1';
  generatedAt: string;
  spanCount: number;
  spans: OtlpSpan[];
  stageLatencies: StageLatencyStats[];
}

function percentile(sorted: ReadonlyArray<number>, pct: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((pct / 100) * sorted.length) - 1));
  return sorted[idx] ?? 0;
}

/**
 * Convert NightProof JSONL flight-recorder entries into standard W3C OpenTelemetry OTLP
 * spans using @future-agi/omega-core's deterministic `toOtelSpans()` transform and
 * aggregate p50 / p95 stage latencies for the /telemetry Mission Control explorer.
 */
export function buildOtelSpanReport(
  entries: ReadonlyArray<Partial<ShiftLogEntry>>,
  traceId = 'nightproof-trace-0001',
): NightProofOtelReport {
  const valid = entries
    .filter((e): e is ShiftLogEntry => typeof e.ts === 'string' && typeof e.actor === 'string')
    .slice(-120);

  const durationsByStage = new Map<string, number[]>();
  const traceEvents: TraceEvent[] = valid.map((e, idx) => {
    const startMs = Date.parse(e.ts);
    const nextMs = idx + 1 < valid.length ? Date.parse(valid[idx + 1]!.ts) : startMs + 25;
    const explicitMs = typeof e.data?.durationMs === 'number' ? e.data.durationMs : null;
    const durationMs = Math.max(1, Math.min(300_000, explicitMs ?? (nextMs > startMs ? nextMs - startMs : 12)));
    const endTime = new Date((Number.isFinite(startMs) ? startMs : Date.now()) + durationMs).toISOString();
    const stageKey = e.stage ?? e.actor;
    const bucket = durationsByStage.get(stageKey) ?? [];
    bucket.push(durationMs);
    durationsByStage.set(stageKey, bucket);

    return {
      id: `evt-${idx + 1}`,
      traceId,
      runId: e.shiftId ?? 'shift-unknown',
      kind: 'span.custom',
      timestamp: endTime,
      data: {
        name: `nightproof.${stageKey}`,
        spanId: `span-${idx + 1}`,
        startTime: e.ts,
        endTime,
        durationMs,
        status: e.level === 'ERROR' ? 'ERROR' : 'OK',
        attributes: {
          'nightproof.actor': e.actor,
          'nightproof.worker_id': e.workerId ?? e.actor,
          'nightproof.session_id': e.sessionId ?? 'default',
          'nightproof.level': e.level ?? 'INFO',
        },
      },
    };
  });

  const spans = traceEvents.length > 0 ? toOtelSpans(traceEvents) : [];
  const stageLatencies: StageLatencyStats[] = [...durationsByStage.entries()]
    .map(([stage, vals]) => {
      const sorted = [...vals].sort((a, b) => a - b);
      return {
        stage,
        count: sorted.length,
        p50Ms: Math.round(percentile(sorted, 50)),
        p95Ms: Math.round(percentile(sorted, 95)),
        maxMs: Math.round(sorted[sorted.length - 1] ?? 0),
      };
    })
    .sort((a, b) => a.stage.localeCompare(b.stage));

  return {
    protocol: 'nightproof-otel/v1',
    generatedAt: new Date().toISOString(),
    spanCount: spans.length,
    spans,
    stageLatencies,
  };
}
