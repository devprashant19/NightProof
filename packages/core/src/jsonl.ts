import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export interface ShiftLogEntry {
  ts: string;
  shiftId: string;
  jobId?: string | null;
  level: 'INFO' | 'WARN' | 'ERROR';
  stage?: string;
  actor: string;
  message: string;
  data?: Record<string, unknown>;
}

/**
 * Append-only durable JSONL + human-readable shift log writer for 6+ hour audit trails.
 */
export class ShiftLogger {
  constructor(
    private readonly jsonlPath: string,
    private readonly textLogPath: string,
  ) {
    mkdirSync(dirname(jsonlPath), { recursive: true });
    mkdirSync(dirname(textLogPath), { recursive: true });
  }

  log(entry: Omit<ShiftLogEntry, 'ts'>): ShiftLogEntry {
    const full: ShiftLogEntry = {
      ts: new Date().toISOString(),
      ...entry,
    };
    appendFileSync(this.jsonlPath, JSON.stringify(full) + '\n', 'utf8');
    const jobTag = full.jobId ? ` [${full.jobId}]` : '';
    const stageTag = full.stage ? ` (${full.stage})` : '';
    appendFileSync(
      this.textLogPath,
      `${full.ts} [${full.level}] [${full.actor}]${jobTag}${stageTag} ${full.message}\n`,
      'utf8',
    );
    return full;
  }
}
