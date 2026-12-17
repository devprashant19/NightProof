import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { NightProofMailbox } from './mailbox.js';
import { runWithConcurrencyPool } from './worker-pool.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('Worker Pool & Mailbox Lease Renewal', () => {
  it('runs bounded concurrency pool with deterministic order and isolates errors', async () => {
    const results = await runWithConcurrencyPool(['a', 'boom', 'c', 'd'], 2, async (item) => {
      if (item === 'boom') {
        throw new Error('repo scan failed');
      }
      return item.toUpperCase();
    });

    expect(results).toHaveLength(4);
    expect(results[0]?.ok).toBe(true);
    expect(results[0]?.value).toBe('A');
    expect(results[1]?.ok).toBe(false);
    expect(results[1]?.error).toBe('repo scan failed');
    expect(results[3]?.value).toBe('D');
  });

  it('renews active worker mailbox leases cleanly and persists extended TTL', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-lease-'));
    tempDirs.push(dir);
    const snapPath = join(dir, 'mailbox.json');
    const mailbox = new NightProofMailbox(snapPath);
    await mailbox.init('s-lease');

    const order = await mailbox.enqueueRepairOrder({
      jobId: 'job-lease-1',
      repo: 'devprashant19/demo',
      cveId: 'CVE-2026-1111',
      packageName: 'ws',
      workerId: 'tirion-surgeon',
    });

    const wrongWorker = await mailbox.renewLease(order.id, 'other-worker');
    expect(wrongWorker).toBeNull();

    const renewed = await mailbox.renewLease(order.id, 'tirion-surgeon', 300_000);
    expect(renewed).not.toBeNull();
    const persisted = JSON.parse(readFileSync(snapPath, 'utf8')) as {
      deliveries: Array<{ id: string; claimExpiresAt: string }>;
    };
    expect(Date.parse(persisted.deliveries[0]!.claimExpiresAt)).toBeGreaterThan(Date.now() + 180_000);
  });
});
