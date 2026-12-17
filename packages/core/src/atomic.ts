import { createHash, randomBytes } from 'node:crypto';
import {
  closeSync,
  fsyncSync,
  mkdirSync,
  openSync,
  renameSync,
  writeSync,
} from 'node:fs';
import { dirname, join } from 'node:path';

/**
 * Compute lowercase hex SHA-256 digest of a UTF-8 string or Buffer.
 */
export function sha256Hex(input: string | Buffer): string {
  return createHash('sha256').update(input).digest('hex');
}

/**
 * Canonicalize an arbitrary JSON-compatible value with sorted object keys
 * so cryptographic hashes remain deterministic across processes.
 */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map((item) => canonicalJson(item)).join(',') + ']';
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort((a, b) => a.localeCompare(b));
  return (
    '{' +
    keys
      .map((k) => JSON.stringify(k) + ':' + canonicalJson(obj[k]))
      .join(',') +
    '}'
  );
}

/**
 * Atomically write data to disk using write-temp + fsync + rename.
 * Survives abrupt SIGKILL without leaving half-written JSON snapshots.
 */
export function atomicWriteFileSync(targetPath: string, content: string): void {
  const dir = dirname(targetPath);
  mkdirSync(dir, { recursive: true });
  const tmpName = `.tmp-${process.pid}-${randomBytes(6).toString('hex')}`;
  const tmpPath = join(dir, tmpName);
  const fd = openSync(tmpPath, 'w', 0o600);
  try {
    writeSync(fd, content, 0, 'utf8');
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  renameSync(tmpPath, targetPath);
}

/**
 * Atomically serialize JSON with pretty formatting for human-readable artifacts.
 */
export function atomicWriteJsonSync(targetPath: string, data: unknown): void {
  atomicWriteFileSync(targetPath, JSON.stringify(data, null, 2) + '\n');
}
