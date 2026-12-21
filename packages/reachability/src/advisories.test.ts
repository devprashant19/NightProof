import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  fetchGhsaAdvisoryMeta,
  parseNpmDependencies,
  queryLiveOsvAdvisories,
  selectBestFixedVersion,
} from './advisories.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('parseNpmDependencies', () => {
  it('parses lockfileVersion 1 nested dependencies and marks direct packages', () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-lockv1-'));
    tempDirs.push(dir);
    writeFileSync(
      join(dir, 'package.json'),
      JSON.stringify({ name: 'v1-app', dependencies: { express: '^4.17.1' } }),
    );
    writeFileSync(
      join(dir, 'package-lock.json'),
      JSON.stringify({
        lockfileVersion: 1,
        dependencies: {
          express: {
            version: '4.17.1',
            dependencies: {
              qs: { version: '6.7.0' },
            },
          },
        },
      }),
    );

    const deps = parseNpmDependencies(dir);
    expect(deps).toHaveLength(2);
    expect(deps.find((d) => d.name === 'express')?.isDirect).toBe(true);
    expect(deps.find((d) => d.name === 'qs')?.isDirect).toBe(false);
  });

  it('hydrates OSV batch vulnerabilities, computes CVSS tiers, and fetches GHSA metadata', async () => {
    const prevFetch = globalThis.fetch;
    globalThis.fetch = (async (url: string | URL) => {
      const target = String(url);
      if (target.endsWith('/v1/querybatch')) {
        return new Response(
          JSON.stringify({
            results: [{ vulns: [{ id: 'GHSA-aaaa-bbbb-cccc' }, { id: 'OSV-LOW-1' }] }],
          }),
          { status: 200 },
        );
      }
      if (target.includes('/v1/vulns/GHSA-aaaa-bbbb-cccc')) {
        return new Response(
          JSON.stringify({
            id: 'GHSA-aaaa-bbbb-cccc',
            aliases: ['CVE-2026-5001'],
            summary: 'Prototype pollution in body parser',
            severity: [{ type: 'CVSS_V3', score: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H' }],
            affected: [
              {
                package: { name: 'body-parser', ecosystem: 'npm' },
                ranges: [{ events: [{ introduced: '1.0.0' }, { fixed: '1.20.3' }] }],
              },
            ],
            references: [{ url: 'https://osv.dev/GHSA-aaaa-bbbb-cccc' }],
          }),
          { status: 200 },
        );
      }
      if (target.includes('/v1/vulns/OSV-LOW-1')) {
        return new Response(
          JSON.stringify({
            id: 'OSV-LOW-1',
            database_specific: { severity: 'LOW' },
          }),
          { status: 200 },
        );
      }
      if (target.includes('api.github.com/advisories/GHSA-aaaa-bbbb-cccc')) {
        return new Response(
          JSON.stringify({ cvss: { score: 8.8 }, summary: 'GHSA summary', severity: 'high' }),
          { status: 200 },
        );
      }
      return new Response('not found', { status: 404 });
    }) as typeof fetch;

    try {
      const advisories = await queryLiveOsvAdvisories([
        { name: 'body-parser', version: '1.19.0', isDirect: true },
      ]);
      expect(advisories).toHaveLength(2);
      expect(advisories[0]?.cveId).toBe('CVE-2026-5001');
      expect(advisories[0]?.severity).toBe('CRITICAL');
      expect(advisories[0]?.fixedVersion).toBe('1.20.3');
      expect(advisories[1]?.severity).toBe('LOW');

      const ghsa = await fetchGhsaAdvisoryMeta('GHSA-aaaa-bbbb-cccc');
      expect(ghsa?.cvssScore).toBe(8.8);
      expect(ghsa?.severity).toBe('HIGH');
      expect(await fetchGhsaAdvisoryMeta('CVE-123')).toBeNull();
    } finally {
      globalThis.fetch = prevFetch;
    }
  });

  it('selectBestFixedVersion never downgrades across SemVer branches and prefers minimal same-major fix', () => {
    expect(selectBestFixedVersion('1.6.8', ['0.31.1', '1.15.2'])).toBe('1.15.2');
    expect(selectBestFixedVersion('1.19.0', ['2.2.0', '1.20.3'])).toBe('1.20.3');
    expect(selectBestFixedVersion('0.13.1', ['0.14.0'])).toBe('0.14.0');
    expect(selectBestFixedVersion('1.6.8', ['0.31.1'])).toBeNull();
    expect(selectBestFixedVersion('invalid', ['2.0.0', '1.0'])).toBe('1.0');
    expect(selectBestFixedVersion('1.0.0', ['bad-ver'])).toBeNull();
    expect(selectBestFixedVersion('1.0.0', [])).toBeNull();
  });
});
