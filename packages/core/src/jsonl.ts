import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export interface ShiftLogEntry {
  ts: string;
  eventSeq: number;
  sessionId: string;
  workerId: string;
  repoCommitSha: string | null;
  osvId: string | null;
  shiftId: string;
  jobId?: string | null;
  level: 'INFO' | 'WARN' | 'ERROR';
  stage?: string;
  actor: string;
  message: string;
  data?: Record<string, unknown>;
}

export type ShiftLogInput = Omit<
  ShiftLogEntry,
  'ts' | 'eventSeq' | 'sessionId' | 'workerId' | 'repoCommitSha' | 'osvId'
> & {
  sessionId?: string;
  workerId?: string;
  repoCommitSha?: string | null;
  osvId?: string | null;
};

/**
 * Append-only durable JSONL + human-readable shift log writer enforcing
 * IETF Agent Security Benchmark millisecond-precision attribution fields.
 */
export class ShiftLogger {
  private seq = 0;

  constructor(
    private readonly jsonlPath: string,
    private readonly textLogPath: string,
    private readonly defaultAttribution: { sessionId?: string; workerId?: string } = {},
  ) {
    mkdirSync(dirname(jsonlPath), { recursive: true });
    mkdirSync(dirname(textLogPath), { recursive: true });
  }

  log(entry: ShiftLogInput): ShiftLogEntry {
    this.seq += 1;
    const full: ShiftLogEntry = {
      ts: new Date().toISOString(),
      eventSeq: this.seq,
      sessionId: entry.sessionId ?? this.defaultAttribution.sessionId ?? `sess-${entry.shiftId}`,
      workerId: entry.workerId ?? this.defaultAttribution.workerId ?? entry.actor,
      repoCommitSha: entry.repoCommitSha ?? null,
      osvId: entry.osvId ?? null,
      ...entry,
    };
    appendFileSync(this.jsonlPath, JSON.stringify(full) + '\n', 'utf8');
    const jobTag = full.jobId ? ` [${full.jobId}]` : '';
    const stageTag = full.stage ? ` (${full.stage})` : '';
    appendFileSync(
      this.textLogPath,
      `${full.ts} [${full.level}] [${full.workerId}|${full.sessionId}]${jobTag}${stageTag} ${full.message}\n`,
      'utf8',
    );
    return full;
  }
}
