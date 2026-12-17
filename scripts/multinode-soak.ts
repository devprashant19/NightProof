import { simulateMultiNodeTenantCluster } from '@nightproof/agents';

/**
 * Layer 8 (F37): Horizontal Multi-Node Scale & Soak Test.
 * Races 3 concurrent Omega nodes over 20 queued repository-CVE tenants on shared SQLite WAL.
 */
async function main(): Promise<void> {
  const tenants = Array.from({ length: 20 }, (_, i) => `org-repo-tenant-${String(i + 1).padStart(2, '0')}`);
  const report = await simulateMultiNodeTenantCluster(tenants, ['node-1', 'node-2', 'node-3']);

  const ok =
    report.uniqueOwnersAssigned === tenants.length &&
    report.duplicateGrants === 0 &&
    report.nodeRuns.every((r) => r.released);

  console.log(JSON.stringify({ verdict: ok ? 'PASS' : 'FAIL', ...report }, null, 2));
  process.exit(ok ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
