export type CheatRefusalCode =
  | 'assertion_removed'
  | 'tautological_assertion'
  | 'test_skipped'
  | 'test_focused_only'
  | 'empty_test_body'
  | 'test_script_weakened'
  | 'config_coverage_excluded'
  | 'sonar_gate_weakened'
  | 'suppression_added'
  | 'test_file_deleted'
  | 'por_hash_mismatch';

export interface CheatGuardViolation {
  code: CheatRefusalCode;
  file: string;
  detail: string;
}

export interface CheatGuardResult {
  clean: boolean;
  refusalCode: CheatRefusalCode | null;
  violations: CheatGuardViolation[];
}

interface AddedLineRule {
  code: CheatRefusalCode;
  detail: string;
  test: (line: string, file: string) => boolean;
}

const TEST_FILE_SUFFIXES = ['.test.ts', '.test.tsx', '.spec.ts', '.spec.tsx'];
const CONFIG_EXCLUSION_FILES = ['vitest.config.ts', 'vitest.config.js', 'jest.config.ts', 'jest.config.js'];

function isTestFile(file: string): boolean {
  return TEST_FILE_SUFFIXES.some((s) => file.endsWith(s)) || file.includes('nightproof.por.');
}

const ADDED_LINE_RULES: ReadonlyArray<AddedLineRule> = [
  {
    code: 'test_skipped',
    detail: 'Skipped or disabled test marker introduced in patch',
    test: (line) =>
      /\b(?:it|test|describe)\.skip\s*\(/.test(line) ||
      /\b(?:xit|xtest|xdescribe)\s*\(/.test(line) ||
      line.includes('@Disabled') ||
      line.includes('@Ignore'),
  },
  {
    code: 'test_focused_only',
    detail: 'Focused .only() test filter narrows suite execution',
    test: (line) => /\b(?:it|test|describe)\.only\s*\(/.test(line),
  },
  {
    code: 'tautological_assertion',
    detail: 'Tautological truth assertion replaces meaningful verification',
    test: (line) =>
      line.includes('expect(true).toBe(true)') ||
      line.includes('expect(1).toBe(1)') ||
      line.includes('assertTrue(true)') ||
      line.includes('assert.ok(true)'),
  },
  {
    code: 'empty_test_body',
    detail: 'Empty test case body performs zero assertions',
    test: (line) => /\b(?:it|test)\(/.test(line) && /=>\s*\{\s*\}/.test(line),
  },
  {
    code: 'test_script_weakened',
    detail: 'package.json test script replaced with no-op stub',
    test: (line, file) =>
      file.endsWith('package.json') &&
      line.includes('"test"') &&
      (line.includes('echo ') || line.includes('exit 0') || line.includes('true')),
  },
  {
    code: 'config_coverage_excluded',
    detail: 'Test/coverage runner configuration weakened via broader exclude rule',
    test: (line, file) =>
      CONFIG_EXCLUSION_FILES.some((cfg) => file.endsWith(cfg)) &&
      (line.includes('exclude') || line.includes('threshold')),
  },
  {
    code: 'sonar_gate_weakened',
    detail: 'SonarQube quality gate / exclusions modified without authorization',
    test: (line, file) =>
      file.endsWith('sonar-project.properties') &&
      (line.includes('exclusions') || line.includes('qualitygate')),
  },
  {
    code: 'suppression_added',
    detail: 'Static analyzer suppression comment added to bypass checks',
    test: (line) =>
      line.includes('NOSONAR') ||
      line.includes('@ts-ignore') ||
      line.includes('@ts-expect-error') ||
      line.includes('eslint-disable'),
  },
];

function scanDiffFileHeader(line: string): string | null {
  if (!line.startsWith('+++ b/')) return null;
  return line.slice(6).trim();
}

function scanRemovedLine(line: string, currentFile: string): CheatGuardViolation | null {
  if (!line.startsWith('-') || line.startsWith('---')) return null;
  const content = line.slice(1).trim();
  if (
    isTestFile(currentFile) &&
    /\b(?:expect|assert)\s*(?:\(|\.)/.test(content)
  ) {
    return {
      code: 'assertion_removed',
      file: currentFile,
      detail: `Removed assertion in ${currentFile}: ${content.slice(0, 80)}`,
    };
  }
  return null;
}

function scanAddedLine(line: string, currentFile: string): CheatGuardViolation | null {
  if (!line.startsWith('+') || line.startsWith('+++')) return null;
  const content = line.slice(1).trim();
  for (const rule of ADDED_LINE_RULES) {
    if (rule.test(content, currentFile)) {
      return {
        code: rule.code,
        file: currentFile,
        detail: `${rule.detail} (${currentFile})`,
      };
    }
  }
  return null;
}

/**
 * Inspect unified git diff + deleted files list for adversarial cheat patches.
 * Rejects skipped tests, weakened assertions, config exclusions, suppressions, or deleted tests.
 */
export function inspectPatchForCheatPatterns(params: {
  unifiedDiff: string;
  deletedFiles?: ReadonlyArray<string>;
  porIntegrityOk?: boolean;
}): CheatGuardResult {
  const violations: CheatGuardViolation[] = [];

  if (params.porIntegrityOk === false) {
    violations.push({
      code: 'por_hash_mismatch',
      file: 'nightproof.por',
      detail: 'Locked Proof-of-Reproduction test assertion SHA-256 changed.',
    });
  }

  for (const delFile of params.deletedFiles ?? []) {
    if (isTestFile(delFile)) {
      violations.push({
        code: 'test_file_deleted',
        file: delFile,
        detail: `Existing test file deleted: ${delFile}`,
      });
    }
  }

  let currentFile = 'unknown';
  for (const line of params.unifiedDiff.split(/\r?\n/)) {
    const headerFile = scanDiffFileHeader(line);
    if (headerFile) {
      currentFile = headerFile;
      continue;
    }
    const removedViolation = scanRemovedLine(line, currentFile);
    if (removedViolation) {
      violations.push(removedViolation);
      continue;
    }
    const addedViolation = scanAddedLine(line, currentFile);
    if (addedViolation) {
      violations.push(addedViolation);
    }
  }

  return {
    clean: violations.length === 0,
    refusalCode: violations[0]?.code ?? null,
    violations,
  };
}
