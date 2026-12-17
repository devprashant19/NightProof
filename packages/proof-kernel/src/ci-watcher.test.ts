import { describe, expect, it } from 'vitest';
import {
  collectTirionMachineDiagnostics,
  inspectDraftPrCiWithTirion,
} from './ci-watcher.js';

describe('Tirion CI Watcher & Universal JSON Telemetry (F39 & F41)', () => {
  it('captures machine-readable JSON diagnostics from tirion doctor, vortex status, and ci status', () => {
    const diag = collectTirionMachineDiagnostics(process.cwd());
    expect(diag.doctor.command).toBe('tirion doctor --json');
    expect(diag.vortex.command).toBe('tirion vortex status --json');
    expect(diag.ciStatus.command).toBe('tirion ci status --json');
  }, 30_000);

  it('polls Draft PR state safely via tirion pr watch without throwing on offline/branch edge cases', () => {
    const res = inspectDraftPrCiWithTirion({
      prRef: 'https://github.com/devprashant19/lyricstify/pull/1',
      repo: 'devprashant19/lyricstify',
      worktreeDir: process.cwd(),
      autoResumeOnFailure: false,
    });
    expect(res.prRef).toContain('lyricstify/pull/1');
    expect(res.repo).toBe('devprashant19/lyricstify');
    expect(res.resumeTriggered).toBe(false);
  }, 30_000);
});
