import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseNpmDependencies } from './advisories.js';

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
});
