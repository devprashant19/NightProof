import { describe, expect, it } from 'vitest';
import { resolveSafeExecutable, resolveSafeNpm, toRepoRelativePosix } from './exec.js';

describe('resolveSafeExecutable', () => {
  it('resolves git, gh, and npm binaries with pinned non-mutable PATH', () => {
    const gitExec = resolveSafeExecutable('git');
    expect(gitExec.command).toMatch(/git(?:\.exe)?$/);
    expect(gitExec.env.PATH).toBeTruthy();

    const ghExec = resolveSafeExecutable('gh');
    expect(ghExec.command).toMatch(/gh(?:\.exe)?$/);
    expect(ghExec.env.PATH).toBeTruthy();

    const npmExec = resolveSafeNpm();
    expect(npmExec.command).toBeTruthy();
    expect(npmExec.env.PATH).toBeTruthy();

    expect(toRepoRelativePosix('/repo', '/repo/runs/vex/doc.cdx.json')).toBe('runs/vex/doc.cdx.json');
    expect(toRepoRelativePosix('G:\\NightProof', 'G:\\NightProof\\runs\\vex\\a.cdx.json')).toMatch(
      /runs\/vex\/a\.cdx\.json$/,
    );
    expect(toRepoRelativePosix('/repo', '')).toBe('');
  });
});
