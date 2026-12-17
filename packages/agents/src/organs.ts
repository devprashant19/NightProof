import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sha256Hex, resolveSafeExecutable } from '@nightproof/core';

/**
 * Context Manager organ: keeps working prompts bounded across 6+ hour runs.
 */
export function compactWorkingContext(lines: string[], maxChars = 6000): string {
  const joined = lines.join('\n');
  if (joined.length <= maxChars) return joined;
  const head = joined.slice(0, Math.floor(maxChars * 0.45));
  const tail = joined.slice(-Math.floor(maxChars * 0.45));
  return `${head}\n... [compacted ${joined.length - maxChars} chars by ContextManager organ] ...\n${tail}`;
}

/**
 * Curiosity organ: prevents infinite identical retries by hashing error signatures
 * and forcing strategy mutation (TaskTree split or RuntimeToolForge).
 */
export class CuriosityOrgan {
  private readonly seenSignatures = new Map<string, number>();

  recordFailure(jobId: string, stderrOrReason: string): {
    repeated: boolean;
    count: number;
    directive: string;
  } {
    const normalized = stderrOrReason.replace(/\d+/g, '#').slice(0, 400);
    const sig = `${jobId}:${sha256Hex(normalized).slice(0, 12)}`;
    const count = (this.seenSignatures.get(sig) ?? 0) + 1;
    this.seenSignatures.set(sig, count);

    if (count >= 2) {
      return {
        repeated: true,
        count,
        directive:
          'CuriosityOrgan triggered: repeated identical failure detected. Mutate strategy via VerifiedTaskTree module decomposition and RuntimeToolForge.',
      };
    }
    return {
      repeated: false,
      count,
      directive: 'Retry once with targeted SonarQube Vortex rule context.',
    };
  }
}

/**
 * Adversarial Verifier organ: inspects real git diff + SHA-256 test assertion lock
 * directly on disk instead of trusting any agent summary.
 */
export function verifyWorktreeIntegrity(
  worktreeDir: string,
  porRelativePath: string,
  expectedReproHash: string,
): { ok: boolean; changedFiles: string[]; reason: string } {
  const porAbs = join(worktreeDir, porRelativePath);
  const currentContent = readFileSync(porAbs, 'utf8');
  const currentHash = sha256Hex(extractAssertionLines(currentContent));
  if (currentHash !== expectedReproHash) {
    return {
      ok: false,
      changedFiles: [],
      reason: `PoR assertion tamper detected: expected ${expectedReproHash}, got ${currentHash}`,
    };
  }

  const gitExec = resolveSafeExecutable('git');
  const diffOut = execFileSync(gitExec.command, ['-C', worktreeDir, 'diff', '--name-only'], {
    encoding: 'utf8',
    env: gitExec.env,
  });
  const changedFiles = diffOut
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (changedFiles.length === 0) {
    return {
      ok: false,
      changedFiles,
      reason: 'AdversarialVerifier rejected empty diff (no repository mutation observed).',
    };
  }

  return { ok: true, changedFiles, reason: 'Worktree diff and PoR assertion lock verified.' };
}

export function extractAssertionLines(source: string): string {
  return source
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /\b(expect|assert|throw|rejects|toBe|toEqual|deepStrictEqual)\b/.test(l))
    .join('\n');
}
