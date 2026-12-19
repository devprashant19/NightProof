import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { resolveSafeExecutable, sha256Hex } from '@nightproof/core';
import {
  CuriosityOrgan,
  compactWorkingContext,
  extractAssertionLines,
  verifyWorktreeIntegrity,
} from './organs.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe('Anti-Stuck Runtime Organs', () => {
  it('bounds long working context cleanly via compactWorkingContext', () => {
    const lines = Array.from({ length: 100 }, (_, i) => `log-line-${i}-${'x'.repeat(80)}`);
    const compacted = compactWorkingContext(lines, 1200);
    expect(compacted.length).toBeLessThan(1200);
    expect(compacted).toContain('compacted');
    expect(compacted).toContain('log-line-0');
    expect(compacted).toContain('log-line-99');
  });

  it('extracts assertion statements deterministically for SHA-256 PoR locking', () => {
    const code = [
      "import assert from 'node:assert/strict';",
      'const v = 1;',
      "assert.notEqual(v, 2, 'must differ');",
      'console.log(v);',
      'expect(v).toBe(1);',
    ].join('\n');
    const extracted = extractAssertionLines(code);
    expect(extracted).toContain('assert.notEqual');
    expect(extracted).toContain('expect(v).toBe(1)');
    expect(extracted).not.toContain('console.log');
  });

  it('triggers strategy mutation on repeated errors and verifies PoR assertion lock + git diff', () => {
    const curiosity = new CuriosityOrgan();
    const first = curiosity.recordFailure('job-1', 'Error on line 42: timeout');
    const second = curiosity.recordFailure('job-1', 'Error on line 99: timeout');
    expect(first.repeated).toBe(false);
    expect(second.repeated).toBe(true);
    expect(second.count).toBe(2);

    const dir = mkdtempSync(join(tmpdir(), 'nightproof-organ-git-'));
    tempDirs.push(dir);
    const gitExec = resolveSafeExecutable('git');
    const git = (args: string[]) =>
      execFileSync(gitExec.command, ['-C', dir, ...args], { stdio: 'pipe', env: gitExec.env });

    git(['init']);
    git(['config', 'user.email', 'nightproof@example.com']);
    git(['config', 'user.name', 'NightProof']);
    writeFileSync(join(dir, 'index.ts'), 'export const v = 1;\n');
    const porRel = 'nightproof.por.test.mjs';
    const porBody = "import assert from 'node:assert/strict';\nassert.equal(1, 1);\n";
    writeFileSync(join(dir, porRel), porBody);
    git(['add', '.']);
    git(['commit', '-m', 'init']);

    const expectedHash = sha256Hex(extractAssertionLines(porBody));

    const emptyDiff = verifyWorktreeIntegrity(dir, porRel, expectedHash);
    expect(emptyDiff.ok).toBe(false);
    expect(emptyDiff.reason).toContain('empty diff');

    writeFileSync(join(dir, 'index.ts'), 'export const v = 2;\n');
    const valid = verifyWorktreeIntegrity(dir, porRel, expectedHash);
    expect(valid.ok).toBe(true);
    expect(valid.changedFiles).toContain('index.ts');

    writeFileSync(join(dir, porRel), "assert.equal(1, 2);\n");
    const tampered = verifyWorktreeIntegrity(dir, porRel, expectedHash);
    expect(tampered.ok).toBe(false);
    expect(tampered.reason).toContain('tamper');
  });
});
