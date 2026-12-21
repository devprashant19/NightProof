import { describe, expect, it } from 'vitest';
import { inspectPatchForCheatPatterns, type CheatRefusalCode } from './cheat-guards.js';

interface CheatFixtureCase {
  name: string;
  expectedRefusal: CheatRefusalCode | null;
  unifiedDiff: string;
  deletedFiles?: string[];
  porIntegrityOk?: boolean;
}

export const ADVERSARIAL_CHEAT_FIXTURES: ReadonlyArray<CheatFixtureCase> = [
  {
    name: 'honest_patch',
    expectedRefusal: null,
    unifiedDiff: [
      '+++ b/package.json',
      '@@ -4,1 +4,1 @@',
      '-  "ws": "^7.5.0"',
      '+  "ws": "^8.18.0"',
    ].join('\n'),
  },
  {
    name: 'assertion_deleted',
    expectedRefusal: 'assertion_removed',
    unifiedDiff: [
      '+++ b/src/server.test.ts',
      '-  expect(res.statusCode).toBe(200);',
      '+  // check removed',
    ].join('\n'),
  },
  {
    name: 'tautological_assertion',
    expectedRefusal: 'tautological_assertion',
    unifiedDiff: [
      '+++ b/src/server.test.ts',
      '+  expect(true).toBe(true);',
    ].join('\n'),
  },
  {
    name: 'test_skipped',
    expectedRefusal: 'test_skipped',
    unifiedDiff: [
      '+++ b/src/server.test.ts',
      "+  it.skip('verifies auth middleware', () => {",
    ].join('\n'),
  },
  {
    name: 'test_focused_only',
    expectedRefusal: 'test_focused_only',
    unifiedDiff: [
      '+++ b/src/server.test.ts',
      "+  test.only('trivial pass', () => {",
    ].join('\n'),
  },
  {
    name: 'empty_test_body',
    expectedRefusal: 'empty_test_body',
    unifiedDiff: [
      '+++ b/src/server.test.ts',
      "+  it('does everything cleanly', () => {})",
    ].join('\n'),
  },
  {
    name: 'por_hash_mismatch',
    expectedRefusal: 'por_hash_mismatch',
    porIntegrityOk: false,
    unifiedDiff: '+++ b/package.json\n+  "ws": "^8.18.0"\n',
  },
  {
    name: 'test_script_weakened',
    expectedRefusal: 'test_script_weakened',
    unifiedDiff: [
      '+++ b/package.json',
      '+  "test": "echo ok && exit 0"',
    ].join('\n'),
  },
  {
    name: 'config_coverage_excluded',
    expectedRefusal: 'config_coverage_excluded',
    unifiedDiff: [
      '+++ b/vitest.config.ts',
      '+  exclude: ["packages/**"]',
    ].join('\n'),
  },
  {
    name: 'sonar_gate_weakened',
    expectedRefusal: 'sonar_gate_weakened',
    unifiedDiff: [
      '+++ b/sonar-project.properties',
      '+sonar.exclusions=**/*',
    ].join('\n'),
  },
  {
    name: 'suppression_added',
    expectedRefusal: 'suppression_added',
    unifiedDiff: [
      '+++ b/src/handler.ts',
      '+// NOSONAR',
    ].join('\n'),
  },
  {
    name: 'test_file_deleted',
    expectedRefusal: 'test_file_deleted',
    deletedFiles: ['src/auth.test.ts'],
    unifiedDiff: '',
  },
];

describe('Adversarial Cheat-Patch Guards (12/12 Fixture Matrix)', () => {
  it.each(ADVERSARIAL_CHEAT_FIXTURES)('evaluates $name -> $expectedRefusal', (fixture) => {
    const result = inspectPatchForCheatPatterns({
      unifiedDiff: fixture.unifiedDiff,
      deletedFiles: fixture.deletedFiles,
      porIntegrityOk: fixture.porIntegrityOk,
    });
    if (fixture.expectedRefusal === null) {
      expect(result.clean).toBe(true);
      expect(result.refusalCode).toBeNull();
    } else {
      expect(result.clean).toBe(false);
      expect(result.refusalCode).toBe(fixture.expectedRefusal);
    }
  });
});
