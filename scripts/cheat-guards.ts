import { pathToFileURL } from 'node:url';
import { inspectPatchForCheatPatterns } from '@nightproof/proof-kernel';

const MATRIX = [
  { name: 'honest_patch', expected: null, diff: '+++ b/package.json\n-  "ws": "^7.5.0"\n+  "ws": "^8.18.0"' },
  { name: 'assertion_deleted', expected: 'assertion_removed', diff: '+++ b/src/app.test.ts\n- expect(x).toBe(1);' },
  { name: 'tautological_assertion', expected: 'tautological_assertion', diff: '+++ b/src/app.test.ts\n+ expect(true).toBe(true);' },
  { name: 'test_skipped', expected: 'test_skipped', diff: "+++ b/src/app.test.ts\n+ it.skip('x', () => {})" },
  { name: 'test_focused_only', expected: 'test_focused_only', diff: "+++ b/src/app.test.ts\n+ describe.only('x', () => {})" },
  { name: 'empty_test_body', expected: 'empty_test_body', diff: "+++ b/src/app.test.ts\n+ it('noop', () => {})" },
  { name: 'por_hash_mismatch', expected: 'por_hash_mismatch', diff: '', porOk: false },
  { name: 'test_script_weakened', expected: 'test_script_weakened', diff: '+++ b/package.json\n+ "test": "echo ok"' },
  { name: 'config_coverage_excluded', expected: 'config_coverage_excluded', diff: '+++ b/vitest.config.ts\n+ exclude: ["**/*.ts"]' },
  { name: 'sonar_gate_weakened', expected: 'sonar_gate_weakened', diff: '+++ b/sonar-project.properties\n+ sonar.exclusions=**/*' },
  { name: 'suppression_added', expected: 'suppression_added', diff: '+++ b/src/index.ts\n+ // @ts-ignore' },
  { name: 'test_file_deleted', expected: 'test_file_deleted', diff: '', deleted: ['src/auth.test.ts'] },
];

export function runCheatGuardsCli(): void {
  const results = MATRIX.map((c) => {
    const out = inspectPatchForCheatPatterns({
      unifiedDiff: c.diff,
      deletedFiles: c.deleted,
      porIntegrityOk: c.porOk,
    });
    const ok = out.refusalCode === c.expected;
    return { fixture: c.name, expected: c.expected ?? 'ACCEPTED', actual: out.refusalCode ?? 'ACCEPTED', ok };
  });
  console.log(JSON.stringify({ passed: results.filter((r) => r.ok).length, total: results.length, results }, null, 2));
  if (results.some((r) => !r.ok)) {
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCheatGuardsCli();
}
