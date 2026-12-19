import { describe, expect, it } from 'vitest';
import { computeBlastRadius, fetchUpstreamMigrationGuide } from './blast-radius.js';

describe('computeBlastRadius & fetchUpstreamMigrationGuide', () => {
  it('clamps coverage below 1.0 and scales linearly with complexity and fan-in', () => {
    const zeroCov = computeBlastRadius({
      impactedFiles: 2,
      astFanIn: 3,
      sonarComplexity: 4,
      coverageRatio: 0,
    });
    expect(zeroCov.score).toBe(24);

    const clamped = computeBlastRadius({
      impactedFiles: 2,
      astFanIn: 3,
      sonarComplexity: 4,
      coverageRatio: 1.5,
    });
    expect(clamped.coverageRatio).toBe(0.99);
    expect(clamped.score).toBeGreaterThan(0);
  });

  it('extracts upstream breaking release notes and falls back safely on missing registry/releases', async () => {
    const prevFetch = globalThis.fetch;
    globalThis.fetch = (async (url: string | URL) => {
      const target = String(url);
      if (target.includes('registry.npmjs.org/missing-pkg')) {
        return new Response('not found', { status: 404 });
      }
      if (target.includes('registry.npmjs.org/body-parser')) {
        return new Response(
          JSON.stringify({
            repository: { url: 'git+https://github.com/expressjs/body-parser.git' },
          }),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify([
          {
            tag_name: 'v2.0.0',
            body: 'BREAKING CHANGE: strict mode default\nRemoved legacy parser option',
          },
        ]),
        { status: 200 },
      );
    }) as typeof fetch;

    try {
      const guide = await fetchUpstreamMigrationGuide('body-parser', '2.0.0');
      expect(guide.repositoryUrl).toBe('https://github.com/expressjs/body-parser');
      expect(guide.releaseTag).toBe('v2.0.0');
      expect(guide.breakingNotes.length).toBeGreaterThan(0);

      const missing = await fetchUpstreamMigrationGuide('missing-pkg');
      expect(missing.repositoryUrl).toBeNull();
      expect(missing.breakingNotes).toEqual([]);
    } finally {
      globalThis.fetch = prevFetch;
    }
  });
});
