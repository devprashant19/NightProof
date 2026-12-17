import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { GovernedProcessHarness } from './harness-os.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('GovernedProcessHarness (Omega Cookbook 44)', () => {
  it('persists SHA-256 content-addressed artifacts and plane snapshots cleanly on disk', async () => {
    const rootDir = mkdtempSync(join(tmpdir(), 'nightproof-harness-'));
    tempDirs.push(rootDir);

    const harness = GovernedProcessHarness.open(rootDir);
    try {
      const artifact = await harness.persistProofArtifact('por-verification-proof', {
        cveId: 'CVE-2026-42033',
        passed: true,
      });

      expect(artifact.verified).toBe(true);
      expect(artifact.sha256).toMatch(/^[a-f0-9]{64}$/);

      const snap = await harness.collectPlaneSnapshots();
      expect(snap.durable).toBe(true);
      expect(snap.artifactCount).toBe(1);
      expect(snap.planes.processes).toBeTruthy();
      expect(snap.planes.promotions).toBeTruthy();

      const files = harness.getPersistenceFileCheck();
      expect(files.artifactsDir).toBe(true);
      expect(existsSync(join(rootDir, 'artifacts'))).toBe(true);
    } finally {
      harness.close();
    }
  });
});
