import { describe, expect, it } from 'vitest';
import { compactWorkingContext, extractAssertionLines } from './organs.js';

describe('Anti-Stuck Runtime Organs', () => {
  it('bounds long working context cleanly via compactWorkingContext', () => {
    const lines = Array.from({ length: 100 }, (_, i) => `log-line-${i}-${'x'.repeat(80)}`);
    const compacted = compactWorkingContext(lines, 1200);
    expect(compacted.length).toBeLessThan(1200);
    expect(compacted).toContain('compacted');
    expect(compacted).toContain('log-line-0');
    expect(compacted).toContain('log-line-99');
  });

  it('extracts assertion statements deterministically for SHA-256 PoR locking', () => {
    const code = [
      "import assert from 'node:assert/strict';",
      'const v = 1;',
      "assert.notEqual(v, 2, 'must differ');",
      'console.log(v);',
      'expect(v).toBe(1);',
    ].join('\n');
    const extracted = extractAssertionLines(code);
    expect(extracted).toContain('assert.notEqual');
    expect(extracted).toContain('expect(v).toBe(1)');
    expect(extracted).not.toContain('console.log');
  });
});
