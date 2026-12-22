import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import { z } from 'zod';
import {
  NightProofDb,
  NightProofMemory,
  getCapabilityMatrix,
} from '@nightproof/core';
import {
  buildSarifReport,
  computeProofLedgerMerkleRoot,
  decideApprovalGate,
  verifyProofLedgerFile,
} from '@nightproof/proof-kernel';
import { buildVexComplianceBundle } from '@nightproof/reachability';
import {
  buildBriefingScript,
  buildNightWatchHandover,
  generateMorningVoiceBriefing,
  renderNightWatchComicSvg,
} from '@nightproof/handover';
import { computeBenchmarkScorecard, renderPrometheusMetrics } from './benchmark.js';
import { computeEmpiricalAblationArms, readRepoAblationCsv } from './ablation.js';
import { computeMetricsSummary } from './metrics.js';
import {
  buildBackendContractMetadata,
  buildJudgeVerifyPayload,
  computeMlTelemetry,
  computeOtelAndScaleTelemetry,
} from './telemetry.js';

export interface ApiServerOptions {
  rootDir: string;
  runsDir: string;
  judgeToken: string;
}

const DecideSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  approver: z.string().min(1).default('judge-operator'),
  reason: z.string().min(1),
});

const MemorySearchSchema = z.object({
  query: z.string().min(1).max(200),
  limit: z.number().int().min(1).max(25).default(8),
});

function readJsonSafe<T>(filePath: string, fallback: T): T {
  if (!existsSync(filePath)) return fallback;
  try {
    return JSON.parse(readFileSync(filePath, 'utf8')) as T;
  } catch {
    return fallback;
  }
}

function readVexDocuments(vexDir: string): Array<{ file: string; data: unknown }> {
  if (!existsSync(vexDir)) return [];
  return readdirSync(vexDir)
    .filter((f) => f.endsWith('.cdx.json'))
    .map((f) => ({
      file: f,
      data: readJsonSafe(join(vexDir, f), null),
    }));
}

function checkJudgeAuth(authHeader: string | undefined, expectedToken: string): boolean {
  if (!expectedToken) return false;
  return authHeader === `Bearer ${expectedToken}`;
}

function resolveAllowedOrigin(origin: string | undefined): string | null {
  if (!origin) return null;
  if (process.env.NIGHTPROOF_ALLOWED_ORIGIN && origin === process.env.NIGHTPROOF_ALLOWED_ORIGIN) {
    return origin;
  }
  if (/^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin)) return origin;
  if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin)) return origin;
  return null;
}

export async function createNightProofApiServer(
  opts: ApiServerOptions,
): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  await app.register(cors, { origin: true });

  const dbPath = join(opts.runsDir, 'nightproof.db');
  const ledgerPath = join(opts.runsDir, 'evidence', 'ledger.json');
  const provenancePath = join(opts.runsDir, 'provenance.json');
  const costPath = join(opts.runsDir, 'cost-savings.json');
  const vexDir = join(opts.runsDir, 'vex');
  const memoryDbPath = join(opts.runsDir, 'omega-memory.db');
  const dreamPath = join(opts.runsDir, 'dream-receipts.json');
  const audioPath = join(opts.runsDir, 'handover-briefing.wav');

  const getDb = (): NightProofDb => new NightProofDb(dbPath);

  app.get('/healthz', async () => ({
    status: 'ok',
    service: 'nightproof-api',
    timestamp: new Date().toISOString(),
  }));

  app.get('/readyz', async (_req, reply) => {
    const dbReady = existsSync(dbPath);
    const ledger = verifyProofLedgerFile(ledgerPath);
    if (!dbReady) {
      return reply.code(200).send({
        ready: true,
        initialized: false,
        ledgerValid: ledger.valid,
        note: 'API healthy; awaiting initial shift run DB.',
      });
    }
    return { ready: true, initialized: true, ledgerValid: ledger.valid };
  });

  app.get('/llms.txt', async (_req, reply) => {
    const db = getDb();
    try {
      const handover = buildNightWatchHandover(db);
      const ledger = verifyProofLedgerFile(ledgerPath);
      const body = [
        '# NightProof — Autonomous Exploitability-Proof & Self-Forging CVE Migration Engine',
        '',
        '> Built with Sonar Tirion + SonarQube Cloud + Future AGI Omega',
        '',
        '## Live Machine-Readable Endpoints',
        '- GET /api/judge/verify : Real-time doctor, ledger, and shift verification status',
        '- GET /api/ablation : 3-arm and 5-repo empirical ablation scorecard',
        '- GET /api/telemetry : OpenTelemetry spans, stage latencies, cluster leases, and CI watch',
        '- GET /api/provenance.json : Complete run provenance and target repository metadata',
        '- GET /api/handover : 07:00 AM Night Watch Handover JSON (funnel, Draft PRs, Honest Hall of Shame)',
        '- GET /api/handover/comic.svg : Dynamic data-driven 4-panel SVG comic strip',
        '- GET /api/handover/audio.wav : 45-second morning voice briefing audio',
        '- GET /api/ledger : Cryptographic SHA-256 hash-chained opr-* proof receipts',
        '- GET /api/reachability : AST reachability jobs, CycloneDX VEX 1.6 docs, and Society debates',
        '- GET /api/stream : Live Server-Sent Events (SSE) telemetry stream',
        '- POST /api/approvals/:id/decide : Bearer-authenticated Recipe 35 wait-node decision',
        '- POST /api/chaos/pull-the-plug : Bearer-authenticated live SIGKILL crash-recovery drill',
        '',
        '## Current Snapshot',
        `- Total Alerts Mapped: ${handover.funnel.totalAlerts}`,
        `- Unreachable Silenced (CycloneDX VEX 1.6): ${handover.funnel.unreachableSilenced}`,
        `- Reachable / Escalated: ${handover.funnel.reachableOrEscalated}`,
        `- Verified Draft PRs Waiting: ${handover.funnel.draftPrsReady}`,
        `- Quarantined (Honest Hall of Shame): ${handover.funnel.quarantinedCount}`,
        `- Ledger Integrity: ${ledger.valid ? 'VALID' : 'UNINITIALIZED_OR_BROKEN'} (${ledger.totalEntries} receipts)`,
      ].join('\n');
      return reply.type('text/plain; charset=utf-8').send(body);
    } finally {
      db.close();
    }
  });

  app.get('/api/provenance.json', async () => {
    const db = getDb();
    try {
      const payload = readJsonSafe(provenancePath, {
        project: 'NightProof',
        builtWith: ['Sonar Tirion', 'SonarQube Cloud', 'Future AGI Omega'],
        generatedAt: new Date().toISOString(),
        runsDir: opts.runsDir,
      });
      return {
        ...payload,
        contract: buildBackendContractMetadata({ rootDir: opts.rootDir, runsDir: opts.runsDir, db }),
      };
    } finally {
      db.close();
    }
  });

  app.get('/api/judge/verify', async () => {
    const db = getDb();
    try {
      return await buildJudgeVerifyPayload(opts.rootDir, opts.runsDir, db);
    } finally {
      db.close();
    }
  });

  app.get('/api/ml', async () => {
    const db = getDb();
    try {
      const ml = await computeMlTelemetry(opts.rootDir, db);
      return {
        ...ml,
        contract: buildBackendContractMetadata({ rootDir: opts.rootDir, runsDir: opts.runsDir, db }),
      };
    } finally {
      db.close();
    }
  });

  app.get('/api/ablation', async () => {
    const db = getDb();
    try {
      const ledger = verifyProofLedgerFile(ledgerPath);
      const arms = computeEmpiricalAblationArms({
        db,
        ledger,
        chaosCsvPath: join(opts.rootDir, 'results', 'chaos.csv'),
        chaosControlCsvPath: join(opts.rootDir, 'results', 'chaos-control.csv'),
      });
      const repos = readRepoAblationCsv(join(opts.rootDir, 'results', 'bench-repos.csv'));
      return {
        generatedAt: new Date().toISOString(),
        arms,
        repos,
        contract: buildBackendContractMetadata({ rootDir: opts.rootDir, runsDir: opts.runsDir, db, ledger }),
      };
    } finally {
      db.close();
    }
  });

  const readTelemetryPayload = async () => {
    const db = getDb();
    try {
      return await computeOtelAndScaleTelemetry(opts.rootDir, opts.runsDir, db);
    } finally {
      db.close();
    }
  };

  app.get('/api/telemetry', readTelemetryPayload);
  app.get('/api/telemetry/spans', readTelemetryPayload);

  app.get('/api/state', async () => {
    const db = getDb();
    try {
      const handover = buildNightWatchHandover(db);
      const events = db.listAuditEvents(60);
      const costRows = db.db
        .prepare('SELECT * FROM cost_ledger ORDER BY created_at DESC LIMIT 50')
        .all();
      const ledger = verifyProofLedgerFile(ledgerPath);
      return {
        handover,
        ledgerSummary: ledger,
        events,
        costEntries: costRows,
        capabilities: getCapabilityMatrix(),
        contract: buildBackendContractMetadata({ rootDir: opts.rootDir, runsDir: opts.runsDir, db, ledger }),
      };
    } finally {
      db.close();
    }
  });

  app.get('/api/metrics/summary', async () => {
    const db = getDb();
    try {
      return computeMetricsSummary(db);
    } finally {
      db.close();
    }
  });

  app.get('/api/vortex/rules', async () => {
    const db = getDb();
    try {
      const audits = db.listVortexAudits();
      const byRule = new Map<string, { ruleKey: string; phase: string; severity: string; count: number }>();
      for (const a of audits) {
        const key = `${a.phase}:${a.rule_key}`;
        const cur = byRule.get(key) ?? {
          ruleKey: a.rule_key,
          phase: a.phase,
          severity: a.severity,
          count: 0,
        };
        cur.count += 1;
        byRule.set(key, cur);
      }
      return { totalAudits: audits.length, rules: [...byRule.values()] };
    } finally {
      db.close();
    }
  });

  app.get('/api/handover', async () => {
    const db = getDb();
    try {
      const handover = buildNightWatchHandover(db);
      return {
        ...handover,
        briefingScript: buildBriefingScript(handover),
        comicUrl: '/api/handover/comic.svg',
        audioUrl: '/api/handover/audio.wav',
        contract: buildBackendContractMetadata({ rootDir: opts.rootDir, runsDir: opts.runsDir, db }),
      };
    } finally {
      db.close();
    }
  });

  app.get('/api/handover/comic.svg', async (_req, reply) => {
    const db = getDb();
    try {
      const handover = buildNightWatchHandover(db);
      const svg = renderNightWatchComicSvg(handover);
      return reply.type('image/svg+xml; charset=utf-8').send(svg);
    } finally {
      db.close();
    }
  });

  app.get('/api/handover/audio.wav', async (_req, reply) => {
    const db = getDb();
    try {
      if (!existsSync(audioPath)) {
        const handover = buildNightWatchHandover(db);
        await generateMorningVoiceBriefing(handover, audioPath);
      }
      const buf = readFileSync(audioPath);
      return reply.type('audio/wav').send(buf);
    } finally {
      db.close();
    }
  });

  app.get('/api/reachability', async () => {
    const db = getDb();
    try {
      const jobs = db.listJobs();
      const debates = db.db.prepare('SELECT * FROM debate_records ORDER BY created_at DESC').all();
      const vexDocs = readVexDocuments(vexDir);
      return { jobs, debates, vexDocs };
    } finally {
      db.close();
    }
  });

  app.get('/api/surgery', async () => {
    const db = getDb();
    try {
      const jobs = db.listJobs().filter((j) => j.reachable === 1);
      const vortexAudits = db.listVortexAudits();
      const forgedTools = db.db
        .prepare('SELECT * FROM tool_forge_records ORDER BY created_at DESC')
        .all();
      const replayDiffs = db.db
        .prepare('SELECT * FROM replay_diffs ORDER BY created_at DESC')
        .all();
      return { jobs, vortexAudits, forgedTools, replayDiffs };
    } finally {
      db.close();
    }
  });

  app.get('/api/ledger', async () => {
    const db = getDb();
    try {
      const ledgerData = readJsonSafe(ledgerPath, {
        protocol: 'nightproof-proof-ledger/v1',
        entries: [],
      });
      const verification = verifyProofLedgerFile(ledgerPath);
      return {
        verification,
        ledger: ledgerData,
        contract: buildBackendContractMetadata({ rootDir: opts.rootDir, runsDir: opts.runsDir, db, ledger: verification }),
      };
    } finally {
      db.close();
    }
  });

  app.get('/api/ledger/verify', async () => {
    const db = getDb();
    try {
      const verification = verifyProofLedgerFile(ledgerPath);
      const merkle = computeProofLedgerMerkleRoot(ledgerPath);
      return {
        verification,
        merkle,
        contract: buildBackendContractMetadata({ rootDir: opts.rootDir, runsDir: opts.runsDir, db, ledger: verification }),
      };
    } finally {
      db.close();
    }
  });

  app.get('/api/sarif', async () => {
    const db = getDb();
    try {
      return buildSarifReport(db);
    } finally {
      db.close();
    }
  });

  app.get('/api/vex/bundle', async () => {
    return buildVexComplianceBundle(vexDir);
  });

  app.get('/api/benchmark', async () => {
    const db = getDb();
    try {
      const ledger = verifyProofLedgerFile(ledgerPath);
      return computeBenchmarkScorecard(db, ledger);
    } finally {
      db.close();
    }
  });

  app.get('/metrics', async (_req, reply) => {
    const db = getDb();
    try {
      const ledger = verifyProofLedgerFile(ledgerPath);
      const card = computeBenchmarkScorecard(db, ledger);
      return reply
        .type('text/plain; version=0.0.4; charset=utf-8')
        .send(renderPrometheusMetrics(card));
    } finally {
      db.close();
    }
  });

  app.get('/api/memory', async () => {
    const mem = await NightProofMemory.open(memoryDbPath, dreamPath);
    try {
      const records = await mem.listAll();
      const dreams = await mem.listDreamReceipts(10);
      const stats = await mem.getBiTemporalStats();
      return {
        backendKind: mem.backendKind,
        stats,
        records,
        dreams,
        blockedAttempts: mem.blockedLog,
      };
    } finally {
      mem.close();
    }
  });

  app.post('/api/memory/search', async (req, reply) => {
    const parsed = MemorySearchSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }
    const mem = await NightProofMemory.open(memoryDbPath, dreamPath);
    try {
      const hits = await mem.recallActive(parsed.data.query, parsed.data.limit);
      const stats = await mem.getBiTemporalStats();
      return { query: parsed.data.query, stats, hits };
    } finally {
      mem.close();
    }
  });

  app.get('/api/governance', async () => {
    const hooks = readJsonSafe(join(opts.rootDir, '.tirion', 'hooks.json'), {});
    const costSavings = readJsonSafe(costPath, {});
    const skillsDir = join(opts.rootDir, '.tirion', 'skills');
    const skills = existsSync(skillsDir)
      ? readdirSync(skillsDir).map((name) => ({
          name,
          content: existsSync(join(skillsDir, name, 'SKILL.md'))
            ? readFileSync(join(skillsDir, name, 'SKILL.md'), 'utf8')
            : '',
        }))
      : [];
    return {
      hooks,
      skills,
      costSavings,
      capabilities: getCapabilityMatrix(),
    };
  });

  app.get('/api/approvals', async () => {
    const db = getDb();
    try {
      return { gates: db.listApprovalGates() };
    } finally {
      db.close();
    }
  });

  app.post('/api/approvals/:id/decide', async (req, reply) => {
    if (!checkJudgeAuth(req.headers.authorization, opts.judgeToken)) {
      return reply.code(401).send({ error: 'Bearer JUDGE_DEMO_TOKEN required for state mutation' });
    }
    const { id } = req.params as { id: string };
    const parsed = DecideSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: parsed.error.flatten() });
    }
    const db = getDb();
    try {
      const updated = decideApprovalGate(
        db,
        id,
        parsed.data.decision,
        parsed.data.approver,
        parsed.data.reason,
      );
      return { gate: updated };
    } catch (err) {
      return reply.code(404).send({ error: (err as Error).message });
    } finally {
      db.close();
    }
  });

  app.post('/api/chaos/pull-the-plug', async (req, reply) => {
    if (!checkJudgeAuth(req.headers.authorization, opts.judgeToken)) {
      return reply.code(401).send({ error: 'Bearer JUDGE_DEMO_TOKEN required for live chaos drill' });
    }
    const drillScript = resolve(opts.rootDir, 'scripts', 'pull-the-plug-drill.mjs');
    const run = spawnSync(process.execPath, ['--no-warnings', drillScript], {
      cwd: opts.rootDir,
      encoding: 'utf8',
      timeout: 30_000,
    });
    return {
      passed: run.status === 0,
      exitCode: run.status,
      stdout: run.stdout,
      stderr: run.stderr,
    };
  });

  app.get('/api/stream', async (req, reply) => {
    const allowedOrigin = resolveAllowedOrigin(req.headers.origin);
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      ...(allowedOrigin
        ? {
            'Access-Control-Allow-Origin': allowedOrigin,
            Vary: 'Origin',
          }
        : {}),
    });

    let seq = Number(req.headers['last-event-id'] ?? 0);
    if (!Number.isFinite(seq) || seq < 0) seq = 0;

    const pushSnapshot = (): void => {
      const db = getDb();
      try {
        seq += 1;
        const handover = buildNightWatchHandover(db);
        const events = db.listAuditEvents(15);
        reply.raw.write(
          `id: ${seq}\nevent: telemetry\ndata: ${JSON.stringify({ handover, events })}\n\n`,
        );
      } finally {
        db.close();
      }
    };

    pushSnapshot();
    const timer = setInterval(pushSnapshot, 3000);
    const keepAlive = setInterval(() => {
      reply.raw.write(': keepalive\n\n');
    }, 15_000);
    req.raw.on('close', () => {
      clearInterval(timer);
      clearInterval(keepAlive);
    });
  });

  return app;
}
