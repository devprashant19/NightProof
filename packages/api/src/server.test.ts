import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { NightProofDb, ShiftLogger } from '@nightproof/core';
import {
  buildBackendContractMetadata,
  createNightProofApiServer,
  resolveDeployedRevision,
} from './index.js';

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const d = tempDirs.pop();
    if (d) rmSync(d, { recursive: true, force: true });
  }
});

describe('NightProof API Validation & Telemetry Routes', () => {
  it('validates POST payloads with Zod and serves all read/judge/telemetry routes', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'nightproof-srv-test-'));
    tempDirs.push(dir);
    const runsDir = join(dir, 'runs');
    const db = new NightProofDb(join(runsDir, 'nightproof.db'));
    db.close();

    const app = await createNightProofApiServer({
      rootDir: dir,
      runsDir,
      judgeToken: 'test-token',
    });

    try {
      for (const url of [
        '/readyz',
        '/api/provenance.json',
        '/api/judge/verify',
        '/api/state',
        '/api/handover',
        '/api/reachability',
        '/api/surgery',
        '/api/ledger',
        '/api/ledger/verify',
        '/api/sarif',
        '/api/vex/bundle',
        '/api/benchmark',
        '/api/ml',
        '/api/ablation',
        '/api/telemetry',
        '/api/telemetry/spans',
        '/metrics',
        '/api/memory',
        '/api/governance',
        '/api/approvals',
        '/api/metrics/summary',
        '/api/vortex/rules',
      ]) {
        const res = await app.inject({ method: 'GET', url });
        expect(res.statusCode).toBe(200);
      }

      const judgeBody = JSON.parse((await app.inject({ method: 'GET', url: '/api/judge/verify' })).body);
      expect(judgeBody.verificationLayers.length).toBe(8);
      expect(judgeBody.omegaSpecs).toBeDefined();
      expect(judgeBody.telemetry).toBeDefined();
      expect(judgeBody.contract).toBeDefined();
      expect(judgeBody.contract.dataState).toBe('UNAVAILABLE');
      expect(judgeBody.contract.environment).toBe('fixture');
      expect(judgeBody.contract.proofReceipts.totalEntries).toBe(0);

      const invalid = await app.inject({
        method: 'POST',
        url: '/api/approvals/wfr-1/decide',
        headers: { Authorization: 'Bearer test-token' },
        payload: { decision: 'invalid-choice', reason: '' },
      });
      expect(invalid.statusCode).toBe(400);

      const notFound = await app.inject({
        method: 'POST',
        url: '/api/approvals/wfr-missing/decide',
        headers: { Authorization: 'Bearer test-token' },
        payload: { decision: 'approved', approver: 'judge', reason: 'checked' },
      });
      expect(notFound.statusCode).toBe(404);

      const unauthChaos = await app.inject({
        method: 'POST',
        url: '/api/chaos/pull-the-plug',
      });
      expect(unauthChaos.statusCode).toBe(401);

      const memSearch = await app.inject({
        method: 'POST',
        url: '/api/memory/search',
        payload: { query: 'fastify', limit: 5 },
      });
      expect(memSearch.statusCode).toBe(200);
      expect(JSON.parse(memSearch.body).query).toBe('fastify');

      const badSearch = await app.inject({
        method: 'POST',
        url: '/api/memory/search',
        payload: { query: '' },
      });
      expect(badSearch.statusCode).toBe(400);

      const sseRes = await app.inject({
        method: 'GET',
        url: '/api/stream',
        headers: { Origin: 'https://night-proof.vercel.app' },
        payloadAsStream: true,
      });
      expect(sseRes.statusCode).toBe(200);
      expect(sseRes.headers['access-control-allow-origin']).toBe('https://night-proof.vercel.app');
      sseRes.stream().destroy();
    } finally {
      await app.close();
    }
  });

  it('serves real ONNX calibration metrics, job predictions, and OTLP spans from /api/ml and /api/telemetry/spans', async () => {
    const runsDir = mkdtempSync(join(tmpdir(), 'nightproof-ml-api-'));
    tempDirs.push(runsDir);
    const repoRoot = resolve(process.cwd());

    const db = new NightProofDb(join(runsDir, 'nightproof.db'));
    const nowIso = new Date().toISOString();
    db.upsertShiftRun({
      shift_id: 'shift-ml-test',
      started_at: nowIso,
      ended_at: null,
      status: 'running',
      crash_count: 0,
      recovered_count: 0,
      total_usd: 0.02,
      max_run_usd: 1.5,
      token_savings_pct: 64,
    });
    db.upsertJob({
      job_id: 'job-ml-1',
      shift_id: 'shift-ml-test',
      repo: 'devprashant19/alpha',
      cve_id: 'CVE-2024-39338',
      package: 'axios',
      installed_version: '1.6.0',
      fixed_version: '1.7.4',
      stage: 'STAGE_5A_PR_WAITING',
      cvss: 8.6,
      reachable: 1,
      reachability_status: 'REACHABLE',
      blast_radius: 4,
      worktree_path: null,
      branch_name: 'nightproof/axios-cve',
      pr_url: 'https://github.com/devprashant19/alpha/pull/12',
      tirion_session_id: 'tirion-sess-1',
      repro_hash: 'sha256-repro-1',
      stage_1_runs: 1,
      attempts: 1,
      error_message: null,
      updated_at: nowIso,
    });
    db.close();

    const logger = new ShiftLogger(
      join(runsDir, 'night-shift-2026-12-17.jsonl'),
      join(runsDir, 'night-shift-2026-12-17.log'),
    );
    logger.log({
      shiftId: 'shift-ml-test',
      jobId: 'job-ml-1',
      level: 'INFO',
      stage: 'STAGE_1_MAPPED',
      actor: 'ReachabilityScout',
      message: 'Reachability AST path traced',
      data: { durationMs: 42 },
    });
    logger.log({
      shiftId: 'shift-ml-test',
      jobId: 'job-ml-1',
      level: 'INFO',
      stage: 'STAGE_3_TIRION_PATCHED',
      actor: 'TirionSurgeon',
      message: 'Applied patch in bubblewrap',
      data: { durationMs: 118 },
    });

    const app = await createNightProofApiServer({
      rootDir: repoRoot,
      runsDir,
      judgeToken: 'test-token',
    });

    try {
      const mlRes = await app.inject({ method: 'GET', url: '/api/ml' });
      expect(mlRes.statusCode).toBe(200);
      const mlBody = JSON.parse(mlRes.body);
      expect(mlBody.available).toBe(true);
      expect(mlBody.datasetsManifest.length).toBeGreaterThanOrEqual(4);
      expect(mlBody.evalReport.priorityModel.metrics.rocAuc).toBeGreaterThan(0.9);
      expect(mlBody.jobPredictions.length).toBe(1);
      expect(mlBody.jobPredictions[0].priority.topDrivers.length).toBeGreaterThan(0);

      const telemetryRes = await app.inject({ method: 'GET', url: '/api/telemetry' });
      expect(telemetryRes.statusCode).toBe(200);
      const spansRes = await app.inject({ method: 'GET', url: '/api/telemetry/spans' });
      expect(spansRes.statusCode).toBe(200);
      const spansBody = JSON.parse(spansRes.body);
      expect(JSON.parse(telemetryRes.body).otel.spanCount).toBe(spansBody.otel.spanCount);
      expect(spansBody.otel.spanCount).toBe(2);
      expect(spansBody.logSpanHours).toBeGreaterThanOrEqual(0);
      expect(spansBody.cluster.duplicateGrants).toBe(0);
      expect(['SIMULATED', 'RECORDED']).toContain(spansBody.clusterDataState);
      expect(spansBody.contract).toBeDefined();
      expect(spansBody.contract.runId).toBe('shift-ml-test');
      expect(spansBody.contract.dataState).toBe('DEGRADED');
      expect(spansBody.contract.failureInfo?.code).toBe('LEDGER_UNINITIALIZED');
      expect(spansBody.ciWatch.length).toBe(1);
      expect(spansBody.automations.length).toBeGreaterThanOrEqual(2);

      // Seed an active Wait Node and test POST approval auth + decision mutation
      const seededDb = new NightProofDb(join(runsDir, 'nightproof.db'));
      seededDb.upsertApprovalGate({
        workflow_run_id: 'wfr-srv-1',
        job_id: 'job-ml-1',
        repo: 'devprashant19/alpha',
        cve_id: 'CVE-2024-39338',
        pr_url: 'https://github.com/devprashant19/alpha/pull/12',
        status: 'waiting',
        approver: null,
        reason: null,
        decided_at: null,
        created_at: nowIso,
      });
      seededDb.close();

      const unauthDecide = await app.inject({
        method: 'POST',
        url: '/api/approvals/wfr-srv-1/decide',
        payload: { decision: 'approved', approver: 'judge', reason: 'ok' },
      });
      expect(unauthDecide.statusCode).toBe(401);

      const okDecide = await app.inject({
        method: 'POST',
        url: '/api/approvals/wfr-srv-1/decide',
        headers: { Authorization: 'Bearer test-token' },
        payload: { decision: 'approved', approver: 'judge', reason: 'verified OPR receipt' },
      });
      expect(okDecide.statusCode).toBe(200);
      expect(JSON.parse(okDecide.body).gate.status).toBe('approved');

      // Direct BackendContractMetadata state machine & revision coverage
      const revRepo = resolveDeployedRevision(repoRoot);
      expect(revRepo).toBeTruthy();
      expect(resolveDeployedRevision(repoRoot)).toBe(revRepo); // cache hit

      const prevGitSha = process.env.NIGHTPROOF_GIT_SHA;
      process.env.NIGHTPROOF_GIT_SHA = 'deadbeef12345678';
      expect(resolveDeployedRevision(runsDir)).toBe('deadbeef1234');
      if (prevGitSha === undefined) delete process.env.NIGHTPROOF_GIT_SHA;
      else process.env.NIGHTPROOF_GIT_SHA = prevGitSha;

      const simDb = new NightProofDb(join(runsDir, 'nightproof.db'));
      try {
        expect(
          buildBackendContractMetadata({
            rootDir: repoRoot,
            runsDir,
            db: simDb,
            simulated: true,
          }).dataState,
        ).toBe('SIMULATED');

        mkdirSync(join(runsDir, 'evidence'), { recursive: true });
        writeFileSync(
          join(runsDir, 'evidence', 'ledger.json'),
          JSON.stringify({ entries: [{ receiptId: 'opr-fake', entryHash: 'bad-hash', prevHash: '0', receipt: { a: 1 } }] }),
          'utf8',
        );
        const badLedgerMeta = buildBackendContractMetadata({
          rootDir: repoRoot,
          runsDir,
          db: simDb,
        });
        expect(badLedgerMeta.dataState).toBe('DEGRADED');
        expect(badLedgerMeta.failureInfo?.code).toBe('LEDGER_VERIFICATION_FAILED');

        const realLedgerDir = resolve(repoRoot, 'runs');
        const liveMeta = buildBackendContractMetadata({
          rootDir: repoRoot,
          runsDir: realLedgerDir,
          db: simDb,
          sonarGate: { status: 'OK' },
        });
        expect(liveMeta.dataState).toBe('LIVE');

        const errSonarMeta = buildBackendContractMetadata({
          rootDir: repoRoot,
          runsDir: realLedgerDir,
          db: simDb,
          sonarGate: { status: 'ERROR', details: 'gate-failed' },
        });
        expect(errSonarMeta.dataState).toBe('DEGRADED');
        expect(errSonarMeta.failureInfo?.code).toBe('SONAR_GATE_ERROR');
      } finally {
        simDb.close();
      }

      const emptyRecRuns = mkdtempSync(join(tmpdir(), 'np-rec-runs-'));
      tempDirs.push(emptyRecRuns);
      const recDb = new NightProofDb(join(emptyRecRuns, 'nightproof.db'));
      try {
        new ShiftLogger(join(emptyRecRuns, 'night-shift-2026-12-22.jsonl'), join(emptyRecRuns, 'shift.log')).log({
          shiftId: 'rec-only',
          level: 'INFO',
          actor: 'ShiftAudit',
          message: 'recorded line',
        });
        const recordedMeta = buildBackendContractMetadata({
          rootDir: emptyRecRuns,
          runsDir: emptyRecRuns,
          db: recDb,
        });
        expect(recordedMeta.dataState).toBe('RECORDED');
      } finally {
        recDb.close();
      }
    } finally {
      await app.close();
    }
  });
});
