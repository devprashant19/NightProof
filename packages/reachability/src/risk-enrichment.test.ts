import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NormalizedAdvisory } from './advisories.js';
import {
  classifyDependencyDepth,
  computeSlaRiskProfile,
  fetchEpssScores,
  formatCallPathTrace,
} from './risk-enrichment.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

const SAMPLE_ADVISORY: NormalizedAdvisory = {
  cveId: 'CVE-2026-42033',
  osvId: 'GHSA-42033',
  aliases: ['CVE-2026-42033'],
  packageName: 'axios',
  installedVersion: '1.6.0',
  fixedVersion: '1.8.2',
  cvssScore: 9.1,
  cvssVector: 'CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H',
  severity: 'CRITICAL',
  summary: 'SSRF in request handler',
  references: [],
  source: 'osv.dev',
};

describe('Reachability Risk & SLA Enrichment', () => {
  it('formats AST call paths and computes EPSS + dependency depth SLA profiles', async () => {
    const trace = formatCallPathTrace({
      verdict: 'REACHABLE',
      callChains: [{ file: 'src/app.ts', line: 12, symbol: 'axios', kind: 'import' }],
      indeterminateReason: null,
    });
    expect(trace).toBe('src/app.ts:12 (import:axios)');
    expect(
      formatCallPathTrace({ verdict: 'UNREACHABLE', callChains: [], indeterminateReason: null }),
    ).toContain('NO_ENTRYPOINT_PATH');

    const deps = [{ name: 'axios', version: '1.6.0', isDirect: true }];
    expect(classifyDependencyDepth('axios', deps)).toBe('direct');
    expect(classifyDependencyDepth('missing', deps)).toBe('unknown');

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ data: [{ cve: 'CVE-2026-42033', epss: '0.84211' }] }),
      }),
    );
    const epss = await fetchEpssScores(['CVE-2026-42033', 'not-a-cve']);
    expect(epss.get('CVE-2026-42033')).toBe(0.84211);

    const profile = computeSlaRiskProfile({
      advisory: SAMPLE_ADVISORY,
      dependencies: deps,
      report: {
        verdict: 'REACHABLE',
        callChains: [{ file: 'src/app.ts', line: 12, symbol: 'axios', kind: 'import' }],
        indeterminateReason: null,
      },
      epssScore: epss.get('CVE-2026-42033') ?? null,
    });
    expect(profile.dependencyDepth).toBe('direct');
    expect(profile.priorityTier).toBe('P0_IMMEDIATE');
    expect(profile.slaHours).toBe(9);
  });

  it('falls back gracefully when EPSS API is unreachable', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    const scores = await fetchEpssScores(['CVE-2026-42033']);
    expect(scores.size).toBe(0);
  });
});
