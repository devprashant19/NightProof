import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { collectNightStats, verifyRunsSha256Sums, writeRunsSha256Sums } from './night-stats.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('NightStats & SHA256SUMS Seal', () => {
  it('computes monotonic timestamp continuity, seals SHA256SUMS, and detects 1-byte tampering', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-stats-test-'));
    tempDirs.push(dir);
    mkdirSync(join(dir, 'evidence'), { recursive: true });
    mkdirSync(join(dir, 'vex'), { recursive: true });

    const lines = [
      JSON.stringify({ ts: '2026-12-20T18:00:00.000Z', message: '[ShiftAudit] cycle=1/20 fiExport=200' }),
      JSON.stringify({ ts: '2026-12-20T20:00:00.000Z', message: '[ShiftAudit] cycle=2/20 fiExport=200' }),
      JSON.stringify({ ts: '2026-12-21T02:15:00.000Z', message: '[ShiftAudit] cycle=3/20 fiExport=200' }),
    ];
    const logPath = join(dir, 'night-shift-2026-12-20.jsonl');
    writeFileSync(logPath, lines.join('\n') + '\n', 'utf8');
    writeFileSync(join(dir, 'evidence', 'ledger.json'), '{"entries":[]}\n', 'utf8');
    writeFileSync(join(dir, 'vex', 'sample.cdx.json'), '{"bomFormat":"CycloneDX"}\n', 'utf8');

    const sealed = writeRunsSha256Sums(dir);
    expect(sealed.filesSealed).toBe(3);

    const stats = collectNightStats(dir);
    expect(stats.totalEvents).toBe(3);
    expect(stats.allOrdered).toBe(true);
    expect(stats.longestContinuousHours).toBe(8.25);
    expect(stats.logs[0]?.fiExportsOk).toBe(3);
    expect(stats.sumsVerification.valid).toBe(true);
    expect(stats.sumsVerification.rawValid).toBe(true);
    expect(stats.sumsVerification.verifiedFiles).toBe(3);

    // Converting sealed log to CRLF must keep normalized valid=true while flagging rawValid=false
    const crlfRaw = readFileSync(logPath, 'utf8').replace(/\n/g, '\r\n');
    writeFileSync(logPath, crlfRaw, 'utf8');
    const crlfCheck = verifyRunsSha256Sums(dir);
    expect(crlfCheck.valid).toBe(true);
    expect(crlfCheck.rawValid).toBe(false);
    expect(crlfCheck.rawMismatches).toContain('night-shift-2026-12-20.jsonl');
    writeFileSync(logPath, crlfRaw.replace(/\r\n/g, '\n'), 'utf8');

    // Missing SHA256SUMS returns present=false
    const emptyDir = mkdtempSync(join(tmpdir(), 'nightproof-empty-sums-'));
    tempDirs.push(emptyDir);
    expect(verifyRunsSha256Sums(emptyDir).present).toBe(false);

    // Modify log content -> must fail SHA256SUMS verification
    writeFileSync(logPath, readFileSync(logPath, 'utf8') + '{"ts":"2026-12-21T01:00:00.000Z"}\n', 'utf8');
    const afterTamper = collectNightStats(dir);
    expect(afterTamper.allOrdered).toBe(false);
    expect(afterTamper.logs[0]?.disorderedTimestamps).toBe(1);
    expect(afterTamper.sumsVerification.valid).toBe(false);
    expect(afterTamper.sumsVerification.mismatches).toContain('night-shift-2026-12-20.jsonl');

    // Delete evidence file -> missing detection
    rmSync(join(dir, 'evidence', 'ledger.json'));
    const afterDelete = verifyRunsSha256Sums(dir);
    expect(afterDelete.valid).toBe(false);
    expect(afterDelete.missing).toContain('evidence/ledger.json');
  });
});
