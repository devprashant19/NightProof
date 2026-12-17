import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { canonicalJson, sha256Hex } from '@nightproof/core';
import { exportCycloneDxVex } from './vex-exporter.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('exportCycloneDxVex', () => {
  it('writes a signed CycloneDX 1.6 VEX artifact with verifiable SHA-256 body digest', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-vex-test-'));
    tempDirs.push(dir);
    const outPath = join(dir, 'repo.cdx.json');

    const doc = exportCycloneDxVex(
      'devprashant19/demo',
      [
        {
          advisory: {
            osvId: 'GHSA-0000-0000-0001',
            cveId: 'CVE-2025-1111',
            aliases: ['CVE-2025-1111'],
            packageName: 'minimatch',
            installedVersion: '3.0.4',
            fixedVersion: '3.0.5',
            severity: 'HIGH',
            cvssScore: 7.5,
            cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:H',
            summary: 'ReDoS in unused code path',
            references: ['https://osv.dev/vulnerability/GHSA-0000-0000-0001'],
            source: 'osv.dev',
          },
          scannedFiles: 14,
          entrypointCount: 2,
          astDigest: 'abc123',
          justificationDetail: 'Package minimatch never imported in production TypeScript AST.',
        },
      ],
      outPath,
    );

    expect(existsSync(outPath)).toBe(true);
    expect(doc.bomFormat).toBe('CycloneDX');
    expect(doc.specVersion).toBe('1.6');
    expect(doc.vulnerabilities).toHaveLength(1);
    expect(doc.vulnerabilities[0]?.analysis.state).toBe('not_affected');

    const raw = JSON.parse(readFileSync(outPath, 'utf8')) as typeof doc;
    const { signature, ...unsigned } = raw;
    expect(signature.algorithm).toBe('SHA-256');
    expect(signature.value).toBe(sha256Hex(canonicalJson(unsigned)));
  });
});
