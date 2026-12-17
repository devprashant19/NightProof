import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import {
  createTenantLeaseManager,
  createTenantLeaseSqliteStore,
  type HeldTenantLease,
} from '@future-agi/omega-core';
import { tmpdir } from 'node:os';

export interface MultiNodeLeaseRun {
  workerId: string;
  acquiredRepos: string[];
  deniedRepos: string[];
  processedJobs: number;
  released: boolean;
}

export interface MultiNodeScaleReport {
  dbPath: string;
  nodesCount: number;
  totalTenants: number;
  uniqueOwnersAssigned: number;
  fencedConflictsPrevented: number;
  duplicateGrants: number;
  nodeRuns: MultiNodeLeaseRun[];
}

/**
 * F37 (Omega Cookbook 73): Horizontal Multi-Node Worker Scaling with Tenant Leases.
 * Multiple independent worker nodes race over shared SQLite WAL using monotonic
 * store-side fencing tokens so no two workers can process or patch the same repo.
 */
export async function simulateMultiNodeTenantCluster(
  repos: ReadonlyArray<string>,
  workerIds: ReadonlyArray<string> = ['node-1', 'node-2', 'node-3'],
  dbPath?: string,
): Promise<MultiNodeScaleReport> {
  const effectiveDir = dbPath ? null : mkdtempSync(join(tmpdir(), 'nightproof-multinode-'));
  const resolvedDb = dbPath ?? join(effectiveDir!, 'tenant-leases.db');
  const store = createTenantLeaseSqliteStore({ databasePath: resolvedDb, timeoutMs: 5000 });

  try {
    if (repos.length === 0) {
      return {
        dbPath: resolvedDb,
        nodesCount: workerIds.length,
        totalTenants: 0,
        uniqueOwnersAssigned: 0,
        fencedConflictsPrevented: 0,
        duplicateGrants: 0,
        nodeRuns: workerIds.map((workerId) => ({
          workerId,
          acquiredRepos: [],
          deniedRepos: [],
          processedJobs: 0,
          released: true,
        })),
      };
    }
    const managers = workerIds.map((ownerId) =>
      createTenantLeaseManager({
        store,
        ownerId,
        ttlMs: 30_000,
        renewIntervalMs: 10_000,
      }),
    );

    const grantedMap = new Map<string, string>();
    const nodeRuns: MultiNodeLeaseRun[] = managers.map((m) => ({
      workerId: m.ownerId,
      acquiredRepos: [],
      deniedRepos: [],
      processedJobs: 0,
      released: false,
    }));

    let duplicateGrants = 0;
    let fencedConflictsPrevented = 0;

    // Interleave acquisition attempts concurrently across all nodes in round-robin waves
    await Promise.all(
      managers.map(async (mgr, nodeIdx) => {
        const run = nodeRuns[nodeIdx]!;
        const orderedRepos = [...repos.slice(nodeIdx % repos.length), ...repos.slice(0, nodeIdx % repos.length)];
        for (const repo of orderedRepos) {
          const tenantId = repo.replace(/[^A-Za-z0-9._:-]+/g, '__');
          const lease: HeldTenantLease | undefined = mgr.tryAcquire(tenantId);
          if (lease) {
            if (grantedMap.has(repo)) {
              duplicateGrants += 1;
            } else {
              grantedMap.set(repo, mgr.ownerId);
            }
            mgr.write(tenantId, {
              event: 'CVE_WORK_CLAIMED',
              repo,
              owner: mgr.ownerId,
              token: lease.token,
              ts: new Date().toISOString(),
            });
            run.acquiredRepos.push(repo);
            run.processedJobs += 1;
          } else {
            run.deniedRepos.push(repo);
            fencedConflictsPrevented += 1;
          }
        }
      }),
    );

    for (let i = 0; i < managers.length; i += 1) {
      managers[i]!.close();
      nodeRuns[i]!.released = true;
    }

    return {
      dbPath: resolvedDb,
      nodesCount: workerIds.length,
      totalTenants: repos.length,
      uniqueOwnersAssigned: grantedMap.size,
      fencedConflictsPrevented,
      duplicateGrants,
      nodeRuns,
    };
  } finally {
    store.close();
    if (effectiveDir) {
      rmSync(effectiveDir, { recursive: true, force: true });
    }
  }
}
