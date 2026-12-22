import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { sha256Hex } from './atomic.js';

export const SHASUMS_FILENAME = 'SHA256SUMS';

export interface RunLogStatsEntry {
  file: string;
  events: number;
  firstTs: string | null;
  lastTs: string | null;
  spanHours: number;
  maxGapMinutes: number;
  disorderedTimestamps: number;
  fiExportsOk: number;
  cyclesCompleted: number;
}

export interface NightStatsReport {
  runsDir: string;
  totalEvents: number;
  totalFiles: number;
  allOrdered: boolean;
  longestContinuousHours: number;
  logs: RunLogStatsEntry[];
  sumsVerification: {
    present: boolean;
    valid: boolean;
    rawValid: boolean;
    verifiedFiles: number;
    mismatches: string[];
    rawMismatches: string[];
    missing: string[];
  };
}

function listSealedFiles(runsDir: string): string[] {
  const targets: string[] = [];
  if (!existsSync(runsDir)) return targets;

  for (const name of readdirSync(runsDir).sort((a, b) => a.localeCompare(b))) {
    if (name.endsWith('.jsonl') || name === 'provenance.json' || name === 'cost-savings.json') {
      targets.push(join(runsDir, name));
    }
  }
  const evidenceDir = join(runsDir, 'evidence');
  if (existsSync(evidenceDir)) {
    for (const name of readdirSync(evidenceDir).sort((a, b) => a.localeCompare(b))) {
      if (name.endsWith('.json')) targets.push(join(evidenceDir, name));
    }
  }
  const vexDir = join(runsDir, 'vex');
  if (existsSync(vexDir)) {
    for (const name of readdirSync(vexDir).sort((a, b) => a.localeCompare(b))) {
      if (name.endsWith('.cdx.json')) targets.push(join(vexDir, name));
    }
  }
  return targets;
}

function analyzeJsonlFile(runsDir: string, file: string): RunLogStatsEntry {
  const raw = readFileSync(join(runsDir, file), 'utf8').trim();
  const lines = raw ? raw.split(/\r?\n/).filter(Boolean) : [];
  let prevMs: number | null = null;
  let firstTs: string | null = null;
  let lastTs: string | null = null;
  let maxGapMs = 0;
  let disordered = 0;
  let fiExportsOk = 0;
  let cyclesCompleted = 0;

  for (const line of lines) {
    const parsed = JSON.parse(line) as { ts?: string; message?: string };
    const ts = parsed.ts ?? null;
    if (ts) {
      if (!firstTs) firstTs = ts;
      lastTs = ts;
      const ms = Date.parse(ts);
      if (Number.isFinite(ms)) {
        if (prevMs !== null) {
          const delta = ms - prevMs;
          if (delta < 0) disordered += 1;
          else if (delta > maxGapMs) maxGapMs = delta;
        }
        prevMs = ms;
      }
    }
    if (parsed.message?.includes('fiExport=200')) fiExportsOk += 1;
    if (parsed.message?.includes('[ShiftAudit]')) cyclesCompleted += 1;
  }

  const spanHours =
    firstTs && lastTs
      ? Number(((Date.parse(lastTs) - Date.parse(firstTs)) / 3_600_000).toFixed(2))
      : 0;

  return {
    file,
    events: lines.length,
    firstTs,
    lastTs,
    spanHours: Math.max(0, spanHours),
    maxGapMinutes: Number((maxGapMs / 60_000).toFixed(2)),
    disorderedTimestamps: disordered,
    fiExportsOk,
    cyclesCompleted,
  };
}

function hashSealedFile(absPath: string): string {
  const normalized = readFileSync(absPath, 'utf8').replace(/\r\n/g, '\n');
  return sha256Hex(normalized);
}

export function writeRunsSha256Sums(runsDirInput: string): { path: string; filesSealed: number } {
  const runsDir = resolve(runsDirInput);
  const files = listSealedFiles(runsDir);
  const lines = files.map((absPath) => {
    const digest = hashSealedFile(absPath);
    const rel = relative(runsDir, absPath).replace(/\\/g, '/');
    return `${digest}  ${rel}`;
  });
  const sumsPath = join(runsDir, SHASUMS_FILENAME);
  writeFileSync(sumsPath, `${lines.join('\n')}\n`, 'utf8');
  return { path: sumsPath, filesSealed: files.length };
}

export function verifyRunsSha256Sums(runsDirInput: string): NightStatsReport['sumsVerification'] {
  const runsDir = resolve(runsDirInput);
  const sumsPath = join(runsDir, SHASUMS_FILENAME);
  if (!existsSync(sumsPath)) {
    return {
      present: false,
      valid: false,
      rawValid: false,
      verifiedFiles: 0,
      mismatches: [],
      rawMismatches: [],
      missing: [],
    };
  }

  const rawLines = readFileSync(sumsPath, 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const mismatches: string[] = [];
  const rawMismatches: string[] = [];
  const missing: string[] = [];
  let verifiedFiles = 0;

  for (const line of rawLines) {
    const splitIdx = line.indexOf('  ');
    if (splitIdx !== 64) {
      mismatches.push(`malformed-line:${line.slice(0, 40)}`);
      continue;
    }
    const expectedHash = line.slice(0, 64);
    const relPath = line.slice(66);
    const absPath = resolve(runsDir, relPath);
    if (!absPath.startsWith(runsDir) || !existsSync(absPath)) {
      missing.push(relPath);
      continue;
    }
    const rawDigest = sha256Hex(readFileSync(absPath));
    if (rawDigest !== expectedHash) {
      rawMismatches.push(relPath);
    }
    const actualHash = hashSealedFile(absPath);
    if (actualHash !== expectedHash) {
      mismatches.push(relPath);
    } else {
      verifiedFiles += 1;
    }
  }

  return {
    present: true,
    valid: mismatches.length === 0 && missing.length === 0 && verifiedFiles > 0,
    rawValid: rawMismatches.length === 0 && missing.length === 0 && verifiedFiles > 0,
    verifiedFiles,
    mismatches,
    rawMismatches,
    missing,
  };
}

export function collectNightStats(runsDirInput: string): NightStatsReport {
  const runsDir = resolve(runsDirInput);
  const jsonlFiles = existsSync(runsDir)
    ? readdirSync(runsDir)
        .filter((f) => f.endsWith('.jsonl'))
        .sort((a, b) => a.localeCompare(b))
    : [];

  const logs = jsonlFiles.map((f) => analyzeJsonlFile(runsDir, f));
  const totalEvents = logs.reduce((acc, item) => acc + item.events, 0);
  const allOrdered = logs.every((item) => item.disorderedTimestamps === 0);
  const longestContinuousHours = logs.reduce((max, item) => Math.max(max, item.spanHours), 0);
  const sumsVerification = verifyRunsSha256Sums(runsDir);

  return {
    runsDir,
    totalEvents,
    totalFiles: logs.length,
    allOrdered,
    longestContinuousHours,
    logs,
    sumsVerification,
  };
}
