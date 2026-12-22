import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  computeBlastRadius,
  exportCycloneDxVex,
  parseNpmDependencies,
  tracePackageReachability,
} from './index.js';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'nightproof-reach-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('NightProof AST Reachability & CycloneDX VEX', () => {
  it('follows barrel exports and escalates unresolved local imports', () => {
    const dir = makeTempDir();
    expect(tracePackageReachability(dir,'hello').verdict).toBe('INDETERMINATE_ESCALATE');
    writeFileSync(join(dir,'types.ts'), "import type { Greeting } from 'hello'; export type { Greeting }");
    expect(tracePackageReachability(dir,'hello').verdict).toBe('UNREACHABLE');
    writeFileSync(join(dir,'index.ts'), "import { greet } from './other.js'; greet()");
    expect(tracePackageReachability(dir,'hello').verdict).toBe('INDETERMINATE_ESCALATE');
    writeFileSync(join(dir,'other.ts'), "export { greet } from 'hello'");
    expect(tracePackageReachability(dir,'hello').verdict).toBe('REACHABLE');
    expect(tracePackageReachability(dir,'unused').verdict).toBe('UNREACHABLE');
  });

  it('distinguishes REACHABLE, UNREACHABLE, and INDETERMINATE_ESCALATE via ts-morph AST', () => {
    const dir = makeTempDir();
    writeFileSync(
      join(dir, 'package.json'),
      JSON.stringify({ name: 'sample', dependencies: { lodash: '4.17.20', ws: '7.0.0' } }),
    );
    writeFileSync(
      join(dir, 'package-lock.json'),
      JSON.stringify({
        lockfileVersion: 3,
        packages: {
          'node_modules/lodash': { version: '4.17.20' },
          'node_modules/ws': { version: '7.0.0' },
        },
      }),
    );
    writeFileSync(
      join(dir, 'server.ts'),
      `import { merge } from 'lodash';\nexport function run(a: any, b: any) { return merge(a, b); }\n`,
    );

    const deps = parseNpmDependencies(dir);
    expect(deps.length).toBe(2);

    const reachable = tracePackageReachability(dir, 'lodash');
    expect(reachable.verdict).toBe('REACHABLE');
    expect(reachable.callChains[0]?.symbol).toContain('merge');

    const unreachable = tracePackageReachability(dir, 'ws');
    expect(unreachable.verdict).toBe('UNREACHABLE');

    writeFileSync(
      join(dir, 'plugin.ts'),
      `export function load(name: string) { return require(name); }\n`,
    );
    const indeterminate = tracePackageReachability(dir, 'ws', true);
    expect(indeterminate.verdict).toBe('INDETERMINATE_ESCALATE');
    expect(indeterminate.indeterminateReason).toContain('require');
  });

  it('computes Blast-Radius and exports signed CycloneDX VEX 1.6', () => {
    const br = computeBlastRadius({
      impactedFiles: 3,
      astFanIn: 4,
      sonarComplexity: 5,
      coverageRatio: 0.4,
    });
    expect(br.score).toBe(36);

    const dir = makeTempDir();
    const vexPath = join(dir, 'test.cdx.json');
    const vex = exportCycloneDxVex(
      'devprashant19/sample',
      [
        {
          advisory: {
            cveId: 'CVE-2024-37890',
            osvId: 'GHSA-3h5v-q93c-6h6q',
            aliases: ['CVE-2024-37890'],
            packageName: 'ws',
            installedVersion: '7.0.0',
            fixedVersion: '7.5.10',
            cvssScore: 7.5,
            cvssVector: null,
            severity: 'HIGH',
            summary: 'DoS in ws',
            references: [],
            source: 'osv.dev',
          },
          scannedFiles: 12,
          entrypointCount: 2,
          astDigest: 'abcd1234',
          justificationDetail: 'No static or dynamic import path from entrypoints',
        },
      ],
      vexPath,
    );

    expect(existsSync(vexPath)).toBe(true);
    expect(vex.specVersion).toBe('1.6');
    expect(vex.vulnerabilities[0]?.analysis.justification).toBe('code_not_reachable');
    const raw = JSON.parse(readFileSync(vexPath, 'utf8'));
    expect(raw.signature.algorithm).toBe('SHA-256');
  });

  it('validates labeled ground-truth reachability corpus with zero false positives or false negatives', () => {
    const cases: Array<{
      name: string;
      pkg: string;
      code: string;
      extraFile?: { name: string; code: string };
      expected: 'REACHABLE' | 'UNREACHABLE' | 'INDETERMINATE_ESCALATE';
    }> = [
      {
        name: 'direct-named-import',
        pkg: 'axios',
        code: `import { get } from 'axios';\nexport const fetchItem = () => get('https://example.test');\n`,
        expected: 'REACHABLE',
      },
      {
        name: 'namespace-import',
        pkg: 'lodash',
        code: `import * as _ from 'lodash';\nexport const merged = (a: object, b: object) => _.merge(a, b);\n`,
        expected: 'REACHABLE',
      },
      {
        name: 'transitive-local-wrapper',
        pkg: 'ws',
        code: `import { openWs } from './socket-helper';\nexport const init = () => openWs();\n`,
        extraFile: {
          name: 'socket-helper.ts',
          code: `import WebSocket from 'ws';\nexport const openWs = () => WebSocket;\n`,
        },
        expected: 'REACHABLE',
      },
      {
        name: 'unused-transitive-dep',
        pkg: 'minimist',
        code: `export function health() { return { ok: true }; }\n`,
        expected: 'UNREACHABLE',
      },
      {
        name: 'commented-out-import-not-executed',
        pkg: 'yaml',
        code: `// import yaml from 'yaml';\nexport const noop = () => 'safe';\n`,
        expected: 'UNREACHABLE',
      },
      {
        name: 'dynamic-computed-require-escalates',
        pkg: 'ms',
        code: `export const dyn = (mod: string) => require(mod);\n`,
        expected: 'INDETERMINATE_ESCALATE',
      },
      {
        name: 'eval-reflection-escalates',
        pkg: 'qs',
        code: `export const unsafe = (expr: string) => eval(expr);\n`,
        expected: 'INDETERMINATE_ESCALATE',
      },
    ];

    for (const tc of cases) {
      const dir = makeTempDir();
      writeFileSync(
        join(dir, 'package.json'),
        JSON.stringify({ name: `gt-${tc.name}`, dependencies: { [tc.pkg]: '1.0.0' } }),
      );
      writeFileSync(join(dir, 'index.ts'), tc.code);
      if (tc.extraFile) {
        writeFileSync(join(dir, tc.extraFile.name), tc.extraFile.code);
      }
      const res = tracePackageReachability(dir, tc.pkg, true);
      expect(res.verdict, tc.name).toBe(tc.expected);
    }
  });
});
