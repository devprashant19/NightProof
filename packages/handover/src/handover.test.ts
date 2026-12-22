import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { NightProofDb } from '@nightproof/core';
import {
  buildBriefingScript,
  buildNightWatchHandover,
  generateMorningVoiceBriefing,
  renderNightWatchComicSvg,
} from './index.js';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'nightproof-handover-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('NightProof Handover & Multi-Modal Generators', () => {
  it('computes real handover summary, 4-panel SVG comic, and WAV briefing', async () => {
    const dir = makeTempDir();
    const db = new NightProofDb(join(dir, 'handover.db'));
    try {
      db.upsertShiftRun({
        shift_id: 'shift-hw',
        started_at: new Date().toISOString(),
        status: 'completed',
        crash_count: 1,
        recovered_count: 1,
        total_usd: 0.42,
        max_run_usd: 10,
        token_savings_pct: 24.5,
      });
      db.upsertJob({
        job_id: 'job-u1',
        shift_id: 'shift-hw',
        repo: 'devprashant19/demo',
        cve_id: 'CVE-2024-1001',
        package: 'ws',
        installed_version: '7.0.0',
        fixed_version: '7.5.10',
        stage: 'STAGE_1_MAPPED',
        cvss: 7.5,
        reachable: 0,
        reachability_status: 'UNREACHABLE',
        blast_radius: 0,
        worktree_path: null,
        branch_name: null,
        pr_url: null,
        tirion_session_id: null,
        repro_hash: null,
        stage_1_runs: 1,
        attempts: 0,
        error_message: null,
        updated_at: new Date().toISOString(),
      });
      db.upsertJob({
        job_id: 'job-p1',
        shift_id: 'shift-hw',
        repo: 'devprashant19/demo',
        cve_id: 'CVE-2024-1002',
        package: 'axios',
        installed_version: '1.5.0',
        fixed_version: '1.7.7',
        stage: 'STAGE_5A_PR_WAITING',
        cvss: 8.6,
        reachable: 1,
        reachability_status: 'REACHABLE',
        blast_radius: 18,
        worktree_path: null,
        branch_name: 'nightproof/job-p1',
        pr_url: 'https://github.com/devprashant19/demo/pull/7',
        tirion_session_id: 'ts-1',
        repro_hash: 'hash1',
        stage_1_runs: 1,
        attempts: 1,
        error_message: null,
        updated_at: new Date().toISOString(),
      });
      db.upsertJob({
        job_id: 'job-q1',
        shift_id: 'shift-hw',
        repo: 'devprashant19/demo',
        cve_id: 'CVE-2024-1003',
        package: 'typeorm',
        installed_version: '0.2.45',
        fixed_version: '0.3.20',
        stage: 'STAGE_5B_QUARANTINED',
        cvss: 7.2,
        reachable: 1,
        reachability_status: 'REACHABLE',
        blast_radius: 64,
        worktree_path: null,
        branch_name: 'nightproof/job-q1',
        pr_url: null,
        tirion_session_id: 'ts-2',
        repro_hash: 'hash2',
        stage_1_runs: 1,
        attempts: 3,
        error_message: 'Complex ORM breaking refactor quarantined safely',
        updated_at: new Date().toISOString(),
      });

      const handover = buildNightWatchHandover(db, 'shift-hw');
      expect(handover.funnel.totalAlerts).toBe(3);
      expect(handover.funnel.unreachableSilenced).toBe(1);
      expect(handover.funnel.draftPrsReady).toBe(1);
      expect(handover.funnel.quarantinedCount).toBe(1);

      const svg = renderNightWatchComicSvg(handover);
      expect(svg).toContain('<svg');
      expect(svg).toContain('3 CVEs -&gt; 1 VEX');
      expect(svg).toContain('1 PRs | 1 HONEST');

      const script = buildBriefingScript(handover);
      expect(script).toContain('3 recorded alerts');
      expect(script).toContain('2 were reachable or escalated');
      expect(script).toContain('Inspect blocked jobs');

      // Test WAV fallback and Gemini inline PCM-to-WAV wrapping without hitting external network
      const origKey = process.env.GEMINI_API_KEY;
      const origFetch = globalThis.fetch;
      delete process.env.GEMINI_API_KEY;
      try {
        const audioPath = join(dir, 'briefing.wav');
        const tts = await generateMorningVoiceBriefing(handover, audioPath);
        expect(existsSync(audioPath)).toBe(true);
        expect(tts.provider).toBe('wav-fallback');
        expect(readFileSync(audioPath).subarray(0, 4).toString('ascii')).toBe('RIFF');

        process.env.GEMINI_API_KEY = 'test-gemini-tts-key';
        globalThis.fetch = (async () =>
          new Response(
            JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [
                      {
                        inlineData: {
                          mimeType: 'audio/L16;rate=24000',
                          data: Buffer.alloc(64, 1).toString('base64'),
                        },
                      },
                    ],
                  },
                },
              ],
            }),
            { status: 200 },
          )) as typeof fetch;

        const gemPath = join(dir, 'briefing-gemini.wav');
        const gemRes = await generateMorningVoiceBriefing(handover, gemPath);
        expect(gemRes.provider).toBe('gemini-tts');
        expect(readFileSync(gemPath).subarray(0, 4).toString('ascii')).toBe('RIFF');
      } finally {
        globalThis.fetch = origFetch;
        if (origKey) process.env.GEMINI_API_KEY = origKey;
        else delete process.env.GEMINI_API_KEY;
      }
    } finally {
      db.close();
    }
  });
});
