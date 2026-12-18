import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { computeEffectKey, EffectInFlightError, SideEffectGateway } from './effect.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe('SideEffectGateway & Real Child-Process SIGKILL Recovery', () => {
  it('survives SIGKILL after remote write before commit via reconcile() with 0 duplicate writes', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-effect-kill-'));
    tempDirs.push(dir);
    const dbPath = join(dir, 'effects.db');
    const remoteLog = join(dir, 'remote-prs.json');
    const readyFlag = join(dir, 'acted.flag');
    const coreEntry = resolve(process.cwd(), 'packages', 'core', 'dist', 'index.js');

    const childScript = `
      import { existsSync, readFileSync, writeFileSync } from 'node:fs';
      import { pathToFileURL } from 'node:url';
      const { SideEffectGateway, computeEffectKey } = await import(pathToFileURL(${JSON.stringify(coreEntry)}).href);
      const gw = new SideEffectGateway(${JSON.stringify(dbPath)});
      const key = computeEffectKey({ repo: 'devprashant19/demo', cve: 'CVE-2026-1', action: 'create_draft_pr' });
      await gw.run({
        key,
        action: 'create_draft_pr',
        reconcile: async () => {
          if (!existsSync(${JSON.stringify(remoteLog)})) return undefined;
          const entries = JSON.parse(readFileSync(${JSON.stringify(remoteLog)}, 'utf8'));
          return entries.find((e) => e.key === key);
        },
        act: async () => {
          const entries = existsSync(${JSON.stringify(remoteLog)}) ? JSON.parse(readFileSync(${JSON.stringify(remoteLog)}, 'utf8')) : [];
          const created = { key, prNumber: 42, url: 'https://github.com/devprashant19/demo/pull/42' };
          entries.push(created);
          writeFileSync(${JSON.stringify(remoteLog)}, JSON.stringify(entries), 'utf8');
          writeFileSync(${JSON.stringify(readyFlag)}, 'acted', 'utf8');
          await new Promise((r) => setTimeout(r, 15000));
          return created;
        },
      });
    `;

    const child = spawn(process.execPath, ['--input-type=module', '-e', childScript], {
      stdio: 'ignore',
    });

    const deadline = Date.now() + 10_000;
    while (!existsSync(readyFlag) && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 40));
    }
    expect(existsSync(readyFlag)).toBe(true);
    const exited = new Promise<void>((resolveExit) => {
      child.once('exit', () => resolveExit());
    });
    process.kill(child.pid!, 'SIGKILL');
    await exited;

    const gw = new SideEffectGateway(dbPath);
    try {
      const key = computeEffectKey({ repo: 'devprashant19/demo', cve: 'CVE-2026-1', action: 'create_draft_pr' });
      let actInvocations = 0;

      // Second attempt after SIGKILL reconciles with existing remote write instead of re-acting
      const second = await gw.run({
        key,
        action: 'create_draft_pr',
        reconcile: async () => {
          if (!existsSync(remoteLog)) return undefined;
          const entries = JSON.parse(readFileSync(remoteLog, 'utf8')) as Array<{ key: string; prNumber: number; url: string }>;
          return entries.find((e) => e.key === key);
        },
        act: async () => {
          actInvocations += 1;
          return { key, prNumber: 99, url: 'duplicate' };
        },
      });

      expect(second.source).toBe('reconciled');
      expect(second.result.prNumber).toBe(42);
      expect(actInvocations).toBe(0);

      // Third attempt reads straight from durable SQLite ledger
      const third = await gw.run({
        key,
        action: 'create_draft_pr',
        reconcile: async () => undefined,
        act: async () => {
          actInvocations += 1;
          return { key, prNumber: 99, url: 'duplicate' };
        },
      });
      expect(third.source).toBe('ledger');
      expect(third.resultHash).toBe(second.resultHash);
      expect(actInvocations).toBe(0);
      expect(gw.listCommitted().length).toBe(1);

      const rawRemote = JSON.parse(readFileSync(remoteLog, 'utf8')) as unknown[];
      expect(rawRemote).toHaveLength(1);
    } finally {
      gw.close();
    }
  });

  it('prevents concurrent execution with EffectInFlightError while lease holds and performs fresh work when absent', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-effect-lock-'));
    tempDirs.push(dir);
    const dbPath = join(dir, 'lock.db');
    const gw1 = new SideEffectGateway(dbPath);
    const gw2 = new SideEffectGateway(dbPath);

    try {
      const key = computeEffectKey({ repo: 'demo', action: 'merge' });
      const pending = gw1.run({
        key,
        action: 'merge',
        leaseMs: 60_000,
        reconcile: async () => {
          await expect(
            gw2.run({
              key,
              action: 'merge',
              reconcile: async () => undefined,
              act: async () => ({ ok: true }),
            }),
          ).rejects.toBeInstanceOf(EffectInFlightError);
          return undefined;
        },
        act: async () => ({ merged: true }),
      });

      const done = await pending;
      expect(done.source).toBe('performed');
      expect(done.result).toEqual({ merged: true });
    } finally {
      gw1.close();
      gw2.close();
    }
  });
});
