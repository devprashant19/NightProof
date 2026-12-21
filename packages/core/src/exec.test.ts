import { describe, expect, it } from 'vitest';
import { resolveSafeExecutable, resolveSafeNpm } from './exec.js';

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
  });
});
