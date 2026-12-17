import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ShiftLogger } from './jsonl.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('ShiftLogger', () => {
  it('appends structured JSONL and human-readable shift log lines', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-log-test-'));
    tempDirs.push(dir);
    const jsonl = join(dir, 'shift.jsonl');
    const text = join(dir, 'shift.log');
    const logger = new ShiftLogger(jsonl, text);

    logger.log({
      shiftId: 'shift-1',
      jobId: 'job-1',
      level: 'INFO',
      stage: 'STAGE_1_MAPPED',
      actor: 'ReachabilityScout',
      message: 'Mapped CVE-2024-1000',
    });

    const parsed = JSON.parse(readFileSync(jsonl, 'utf8').trim());
    expect(parsed.actor).toBe('ReachabilityScout');
    expect(parsed.jobId).toBe('job-1');
    expect(parsed.sessionId).toBe('sess-shift-1');
    expect(parsed.workerId).toBe('ReachabilityScout');
    expect(parsed.eventSeq).toBe(1);
    expect(readFileSync(text, 'utf8')).toContain('[ReachabilityScout|sess-shift-1] [job-1] (STAGE_1_MAPPED)');
  });
});
