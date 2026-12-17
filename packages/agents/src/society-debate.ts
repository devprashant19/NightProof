import type { NightProofDb, ResilientModelRouter } from '@nightproof/core';
import { assertCapability } from '@nightproof/core';
import type { AstReachabilityReport } from '@nightproof/reachability';

export interface SocietyDebateOutcome {
  debateId: string;
  verdict: 'REACHABLE' | 'UNREACHABLE' | 'QUARANTINE';
  confidence: number;
  dissent: {
    hasDissent: boolean;
    dissenters: string[];
    reason: string;
  };
  rounds: Array<{
    round: number;
    exploitResearcher: string;
    appDefender: string;
  }>;
  judgeReasoning: string;
}

/**
 * Bounded 2-round security debate (ExploitResearcher vs AppDefender) with
 * deterministic SocietyDebateJudge and preserved explicit dissent records
 * for ambiguous dynamic require()/eval() paths.
 */
export async function runReachabilitySocietyDebate(
  db: NightProofDb,
  router: ResilientModelRouter,
  input: {
    jobId: string;
    repo: string;
    cveId: string;
    packageName: string;
    astReport: AstReachabilityReport;
  },
): Promise<SocietyDebateOutcome> {
  assertCapability('SocietyDebate', 'ast:trace');

  const evidenceSummary = [
    `Repo: ${input.repo}`,
    `CVE: ${input.cveId}`,
    `Package: ${input.packageName}`,
    `AST Reason: ${input.astReport.indeterminateReason ?? 'Dynamic indirection'}`,
    `Scanned Files: ${input.astReport.scannedFiles}, Entrypoints: ${input.astReport.entrypointCount}`,
  ].join('\n');

  const round1Exploit = await router.complete({
    role: 'ReachabilityScout',
    jobId: input.jobId,
    systemPrompt:
      'You are ExploitResearcher in a security peer review. Argue conservatively why the dynamic path might load or invoke the vulnerable package. End with VERDICT: REACHABLE or UNREACHABLE.',
    userPrompt: `Round 1 Opening Analysis:\n${evidenceSummary}`,
    maxTokens: 500,
  });

  const round1Defender = await router.complete({
    role: 'GatekeeperVerifier',
    jobId: input.jobId,
    systemPrompt:
      'You are AppDefender in a security peer review. Critique whether user-controlled input can reach the dynamic loader or if it is static/dead. End with VERDICT: REACHABLE or UNREACHABLE.',
    userPrompt: `Round 1 Opening Analysis:\n${evidenceSummary}`,
    maxTokens: 500,
  });

  const round2Exploit = await router.complete({
    role: 'ReachabilityScout',
    jobId: input.jobId,
    systemPrompt:
      'Rebut AppDefender concisely in 3 sentences. State final stance: VERDICT: REACHABLE or UNREACHABLE.',
    userPrompt: `AppDefender argued:\n${round1Defender.text}\n\nEvidence:\n${evidenceSummary}`,
    maxTokens: 350,
  });

  const round2Defender = await router.complete({
    role: 'GatekeeperVerifier',
    jobId: input.jobId,
    systemPrompt:
      'Respond to ExploitResearcher concisely in 3 sentences. State final stance: VERDICT: REACHABLE or UNREACHABLE.',
    userPrompt: `ExploitResearcher argued:\n${round1Exploit.text}\n\nEvidence:\n${evidenceSummary}`,
    maxTokens: 350,
  });

  const exploitReachable = /\bVERDICT:\s*REACHABLE\b/i.test(round2Exploit.text);
  const defenderReachable = /\bVERDICT:\s*REACHABLE\b/i.test(round2Defender.text);

  // Fail-closed security rule: if ExploitResearcher sees a path or sides disagree, escalate conservatively
  const verdict: 'REACHABLE' | 'UNREACHABLE' | 'QUARANTINE' =
    exploitReachable && defenderReachable
      ? 'REACHABLE'
      : !exploitReachable && !defenderReachable
        ? 'UNREACHABLE'
        : 'REACHABLE';

  const hasDissent = exploitReachable !== defenderReachable;
  const dissenters = hasDissent
    ? [defenderReachable ? 'ExploitResearcher' : 'AppDefender']
    : [];
  const dissentReason = hasDissent
    ? 'Debaters split on dynamic require/eval reachability; fail-closed conservative escalation applied.'
    : 'Unanimous 2-round consensus.';

  const debateId = `deb-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const rounds = [
    { round: 1, exploitResearcher: round1Exploit.text, appDefender: round1Defender.text },
    { round: 2, exploitResearcher: round2Exploit.text, appDefender: round2Defender.text },
  ];

  db.db
    .prepare(`
      INSERT INTO debate_records (
        debate_id, job_id, verdict, confidence, dissent_json, rounds_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      debateId,
      input.jobId,
      verdict,
      hasDissent ? 0.62 : 0.92,
      JSON.stringify({ hasDissent, dissenters, reason: dissentReason }),
      JSON.stringify(rounds),
      new Date().toISOString(),
    );

  return {
    debateId,
    verdict,
    confidence: hasDissent ? 0.62 : 0.92,
    dissent: { hasDissent, dissenters, reason: dissentReason },
    rounds,
    judgeReasoning: dissentReason,
  };
}
