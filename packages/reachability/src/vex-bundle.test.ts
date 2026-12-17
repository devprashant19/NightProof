import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { exportCycloneDxVex } from './vex-exporter.js';
import { buildVexComplianceBundle } from './vex-bundle.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('buildVexComplianceBundle', () => {
  it('verifies signatures and aggregates multi-repository CycloneDX VEX 1.6 documents', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-vex-bundle-'));
    tempDirs.push(dir);

    exportCycloneDxVex(
      'devprashant19/alpha',
      [
        {
          advisory: {
            cveId: 'CVE-2026-1001',
            osvId: 'GHSA-1001',
            aliases: ['CVE-2026-1001'],
            packageName: 'unused-pkg',
            installedVersion: '1.0.0',
            fixedVersion: '1.0.1',
            cvssScore: 5.3,
            cvssVector: null,
            severity: 'MEDIUM',
            summary: 'Unused',
            references: [],
            source: 'osv.dev',
          },
          scannedFiles: 8,
          entrypointCount: 1,
          astDigest: 'digest1',
          justificationDetail: 'Unreachable from app entrypoints.',
        },
      ],
      join(dir, 'alpha.cdx.json'),
    );

    writeFileSync(join(dir, 'corrupt.cdx.json'), '{bad json', 'utf8');

    const bundle = buildVexComplianceBundle(dir);
    expect(bundle.repositoryCount).toBe(1);
    expect(bundle.totalSilencedAdvisories).toBe(1);
    expect(bundle.verifiedSignatureCount).toBe(1);
    expect(bundle.bundleDigest).toMatch(/^[a-f0-9]{64}$/);
  });
});
