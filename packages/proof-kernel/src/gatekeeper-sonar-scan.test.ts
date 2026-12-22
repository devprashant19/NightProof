import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

const spawnMock = vi.fn();

vi.mock('node:child_process', () => ({
  spawnSync: (...args: unknown[]) => spawnMock(...args),
  execFileSync: vi.fn(),
}));

import {
  resolveTargetSonarProjectKey,
  runWorktreeSonarScan,
  verifyBehavioralBaseline,
} from './gatekeeper.js';

describe('Gatekeeper SonarScanner & Behavioral Helpers', () => {
  const dirs: string[] = [];

  afterEach(() => {
    spawnMock.mockReset();
    delete process.env.SONAR_TARGET_PROJECTS_JSON;
    while (dirs.length) {
      const d = dirs.pop();
      if (d) rmSync(d, { recursive: true, force: true });
    }
  });

  it('covers SONAR_TARGET_PROJECTS_JSON lookup, verifyBehavioralBaseline error/empty branches, and runWorktreeSonarScan statuses', () => {
    const root = mkdtempSync(join(tmpdir(), 'np-gk-scan-'));
    dirs.push(root);
    const parent = join(root, 'repo');
    const wt = join(root, 'wt');
    mkdirSync(parent, { recursive: true });
    mkdirSync(wt, { recursive: true });

    expect(verifyBehavioralBaseline(parent, wt).status).toBe('PRESERVED');

    writeFileSync(join(parent, 'package.json'), '{bad-json', 'utf8');
    writeFileSync(join(wt, 'package.json'), '{"main":"dist/index.js"}', 'utf8');
    const parseErr = verifyBehavioralBaseline(parent, wt);
    expect(parseErr.status).toBe('REGRESSED');
    expect(parseErr.detail).toContain('Behavioral baseline parse failed');

    expect(
      resolveTargetSonarProjectKey('devprashant19/demo', undefined, {
        SONAR_TARGET_PROJECTS_JSON: '{"devprashant19/demo":"custom_key"}',
      }),
    ).toBe('custom_key');
    expect(
      resolveTargetSonarProjectKey('devprashant19/demo', undefined, {
        SONAR_TARGET_PROJECTS_JSON: '{invalid-json',
      }),
    ).toBe('devprashant19_demo');

    const prevToken = process.env.SONAR_TOKEN;
    try {
      delete process.env.SONAR_TOKEN;
      expect(
        runWorktreeSonarScan({
          worktreePath: wt,
          projectKey: 'devprashant19_demo',
          commitSha: '1234567890abcdef',
        }).ok,
      ).toBe(false);

      process.env.SONAR_TOKEN = 'test-sonar-token';
      spawnMock.mockReturnValueOnce({ status: 0, stdout: 'ok', stderr: '' });
      const okScan = runWorktreeSonarScan({
        worktreePath: wt,
        projectKey: 'devprashant19_demo',
        commitSha: '1234567890abcdef',
      });
      expect(okScan.ok).toBe(true);
      expect(okScan.detail).toContain('SonarScanner completed');

      spawnMock.mockReturnValueOnce({ status: 1, stdout: '', stderr: 'scanner-timeout' });
      const errScan = runWorktreeSonarScan({
        worktreePath: wt,
        projectKey: 'devprashant19_demo',
        commitSha: '1234567890abcdef',
      });
      expect(errScan.ok).toBe(false);
      expect(errScan.detail).toContain('SonarScanner failed');
    } finally {
      if (prevToken === undefined) delete process.env.SONAR_TOKEN;
      else process.env.SONAR_TOKEN = prevToken;
    }
  });
});
