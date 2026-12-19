import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  BudgetExhaustedError,
  NightProofDb,
  ResilientModelRouter,
  SharedSpendLedger,
} from './index.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('ResilientModelRouter budget guard', () => {
  it('blocks completion requests when shared spend ledger is exhausted', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-router-test-'));
    tempDirs.push(dir);
    const db = new NightProofDb(join(dir, 'router.db'));
    try {
      db.upsertShiftRun({
        shift_id: 'shift-r1',
        started_at: new Date().toISOString(),
        status: 'running',
        crash_count: 0,
        recovered_count: 0,
        total_usd: 0,
        max_run_usd: 0.05,
        token_savings_pct: 0,
      });
      const ledger = new SharedSpendLedger(db, 'shift-r1', 0.05);
      ledger.record({
        shiftId: 'shift-r1',
        agentRole: 'TirionSurgeon',
        provider: 'gemini',
        model: 'gemini-2.5-pro',
        promptTokens: 1000,
        completionTokens: 200,
        usdCost: 0.045,
      });

      const router = new ResilientModelRouter(ledger, 'shift-r1');
      await expect(
        router.complete({
          role: 'TirionSurgeon',
          systemPrompt: 'sys',
          userPrompt: 'usr',
        }),
      ).rejects.toThrow(BudgetExhaustedError);
    } finally {
      db.close();
    }
  });

  it('retries 502/429 responses and fails over across providers while recording spend', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-router-failover-'));
    tempDirs.push(dir);
    const db = new NightProofDb(join(dir, 'router-failover.db'));
    const prevFetch = globalThis.fetch;
    const prevGemini = process.env.GEMINI_API_KEY;
    const prevGroq = process.env.GROQ_API_KEY;
    const prevOpenRouter = process.env.OPENROUTER_API_KEY;

    let calls = 0;
    process.env.GEMINI_API_KEY = 'test-gem-key';
    process.env.GROQ_API_KEY = 'test-groq-key';
    delete process.env.OPENROUTER_API_KEY;

    globalThis.fetch = (async (url: string | URL) => {
      calls += 1;
      const target = String(url);
      if (target.includes('generativelanguage.googleapis.com')) {
        return new Response('rate limit', { status: 429 });
      }
      return new Response(
        JSON.stringify({
          choices: [{ message: { content: 'fallback ok' } }],
          usage: { prompt_tokens: 120, completion_tokens: 30 },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }) as typeof fetch;

    try {
      db.upsertShiftRun({
        shift_id: 'shift-r2',
        started_at: new Date().toISOString(),
        status: 'running',
        crash_count: 0,
        recovered_count: 0,
        total_usd: 0,
        max_run_usd: 5.0,
        token_savings_pct: 0,
      });
      const ledger = new SharedSpendLedger(db, 'shift-r2', 5.0);
      const router = new ResilientModelRouter(ledger, 'shift-r2');
      const res = await router.complete({
        role: 'ReachabilityScout',
        jobId: 'job-r2',
        systemPrompt: 'sys',
        userPrompt: 'prompt text',
      });
      expect(res.provider).toBe('groq');
      expect(res.text).toBe('fallback ok');
      expect(res.attempts).toBe(3);
      expect(calls).toBe(3);
      expect(res.promptTokens).toBe(120);

      // Verify missing keys on preferred openrouter endpoint throws cleanly
      await expect(
        router.complete({
          role: 'CustomRole',
          systemPrompt: 's',
          userPrompt: 'u',
          preferredChain: [
            { provider: 'openrouter', model: 'm1', inputPerMillionUsd: 0, outputPerMillionUsd: 0 },
          ],
        }),
      ).rejects.toThrow('OPENROUTER_API_KEY is not set');
    } finally {
      globalThis.fetch = prevFetch;
      if (prevGemini === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevGemini;
      if (prevGroq === undefined) delete process.env.GROQ_API_KEY;
      else process.env.GROQ_API_KEY = prevGroq;
      if (prevOpenRouter === undefined) delete process.env.OPENROUTER_API_KEY;
      else process.env.OPENROUTER_API_KEY = prevOpenRouter;
      db.close();
    }
  });
});
