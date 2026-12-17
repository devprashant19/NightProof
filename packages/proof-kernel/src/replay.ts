import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  compareSubagentSessionReplays,
  createSubagentSessionReplay,
  type SubagentSessionRecord,
} from '@future-agi/omega-core';
import type { NightProofDb, NightProofMemory } from '@nightproof/core';

export interface ReplaySeverityDiffSummary {
  diffId: string;
  attempt1Findings: number;
  attempt2Findings: number;
  severityDelta: string;
  summary: string;
}

/**
 * Compare Attempt #1 failure vs Attempt #2 Vortex-guided session replays using
 * @future-agi/omega-core's SubagentSessionReplay comparator and persist forensics.
 */
export function recordSessionReplayDiff(
  db: NightProofDb,
  jobId: string,
  baselineSession: SubagentSessionRecord,
  candidateSession: SubagentSessionRecord,
): ReplaySeverityDiffSummary {
  const baselineReplay = createSubagentSessionReplay(baselineSession);
  const candidateReplay = createSubagentSessionReplay(candidateSession);
  const cmp = compareSubagentSessionReplays(baselineReplay, candidateReplay);

  const attempt1Findings =
    cmp.metrics.baselineCriticalFindings + cmp.metrics.baselineWarningFindings;
  const attempt2Findings =
    cmp.metrics.candidateCriticalFindings + cmp.metrics.candidateWarningFindings;
  const severityDelta = `critical:${cmp.metrics.criticalFindingDelta},warning:${cmp.metrics.warningFindingDelta}`;
  const diffId = `rpl-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;

  db.db
    .prepare(`
      INSERT INTO replay_diffs (
        diff_id, job_id, attempt_1_findings, attempt_2_findings,
        severity_delta, summary_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      diffId,
      jobId,
      attempt1Findings,
      attempt2Findings,
      severityDelta,
      JSON.stringify({
        improved: cmp.improved,
        regressed: cmp.regressed,
        score: cmp.score,
        summary: cmp.summary,
        changes: cmp.changes,
      }),
      new Date().toISOString(),
    );

  return {
    diffId,
    attempt1Findings,
    attempt2Findings,
    severityDelta,
    summary: cmp.summary,
  };
}

export interface TraceLearningOutcome {
  promoted: boolean;
  lessonId: string | null;
  skillCandidatePath: string | null;
  reason: string;
}

/**
 * Gated Trace Learning (`learnFromTrace` equivalent): extracts failure lessons from
 * quarantined/retried CVE runs and promotes a skill/playbook entry ONLY when the
 * held-out secret/regression check passes.
 */
export async function learnFromNightShiftTrace(params: {
  memory: NightProofMemory;
  skillsDraftDir: string;
  repo: string;
  cveId: string;
  packageName: string;
  failureTrace: string;
  heldOutCheckPassed: boolean;
}): Promise<TraceLearningOutcome> {
  if (!params.heldOutCheckPassed) {
    return {
      promoted: false,
      lessonId: null,
      skillCandidatePath: null,
      reason: 'Held-out evaluation gate rejected promotion; trace kept in quarantine only.',
    };
  }

  const lesson = await params.memory.rememberLesson({
    repo: params.repo,
    cveId: params.cveId,
    content: `Trace lesson for ${params.packageName} (${params.cveId}): ${params.failureTrace.slice(0, 260)}`,
    importance: 0.85,
    tags: ['trace-learning', 'promoted'],
  });

  mkdirSync(params.skillsDraftDir, { recursive: true });
  const candidatePath = join(
    params.skillsDraftDir,
    `learned-${params.packageName.replace(/[^a-zA-Z0-9_-]/g, '-')}.md`,
  );
  writeFileSync(
    candidatePath,
    [
      `# Promoted Trace Playbook: ${params.packageName}`,
      `- Source CVE: ${params.cveId} (${params.repo})`,
      `- Lesson ID: ${lesson.id}`,
      `- Guidance: ${params.failureTrace.slice(0, 400)}`,
    ].join('\n'),
    'utf8',
  );

  return {
    promoted: true,
    lessonId: lesson.id,
    skillCandidatePath: candidatePath,
    reason: 'Held-out gate returned promote; persisted lesson & candidate playbook.',
  };
}
