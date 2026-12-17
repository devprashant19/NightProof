import { describe, expect, it } from 'vitest';
import { simulateMultiNodeTenantCluster } from './tenant-cluster.js';

describe('Multi-Node Tenant Lease Cluster (Omega Cookbook 73)', () => {
  it('isolates concurrent worker nodes across repos with zero duplicate grants', async () => {
    const repos = [
      'devprashant19/express-typescript-starter',
      'devprashant19/fastify-typescript',
      'devprashant19/leetcode-clone-youtube',
      'devprashant19/lyricstify',
    ];
    const report = await simulateMultiNodeTenantCluster(repos, ['node-1', 'node-2', 'node-3']);

    expect(report.nodesCount).toBe(3);
    expect(report.totalTenants).toBe(4);
    expect(report.uniqueOwnersAssigned).toBe(4);
    expect(report.duplicateGrants).toBe(0);
    expect(report.fencedConflictsPrevented).toBeGreaterThanOrEqual(8);
    expect(report.nodeRuns.every((r) => r.released)).toBe(true);
  });

  it('handles empty repository lists cleanly without division errors', async () => {
    const empty = await simulateMultiNodeTenantCluster([], ['node-1', 'node-2']);
    expect(empty.uniqueOwnersAssigned).toBe(0);
    expect(empty.duplicateGrants).toBe(0);
  });
});
