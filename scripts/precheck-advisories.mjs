#!/usr/bin/env node
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

/**
 * Deterministic zero-cost pre-filter for Tirion Automations (F40).
 * Exits 0 cleanly with zero LLM spend when cached advisory / Sonar state is unchanged.
 */
async function main() {
  const rootDir = process.cwd();
  const sonarOnly = process.argv.includes('--sonar-only');
  const envPath = join(rootDir, '.env');
  let sonarToken = process.env.SONAR_TOKEN ?? '';
  if (!sonarToken && existsSync(envPath)) {
    for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
      if (line.startsWith('SONAR_TOKEN=')) {
        sonarToken = line.slice('SONAR_TOKEN='.length).trim();
      }
    }
  }

  if (sonarOnly && sonarToken) {
    const projectKey = process.env.SONAR_PROJECT_KEY ?? 'devprashant19_NightProof';
    const auth = Buffer.from(`${sonarToken}:`).toString('base64');
    const res = await fetch(
      `https://sonarcloud.io/api/qualitygates/project_status?projectKey=${encodeURIComponent(projectKey)}`,
      { headers: { Authorization: `Basic ${auth}` } },
    );
    const data = await res.json();
    const status = data?.projectStatus?.status ?? 'NONE';
    console.log(JSON.stringify({ mode: 'sonar-precheck', projectKey, status, spendUsd: 0 }));
    process.exit(status === 'OK' ? 0 : 2);
  }

  const metricsPath = resolve(rootDir, 'packages', 'web', 'public', 'snapshot', 'metrics.json');
  const pendingCount = existsSync(metricsPath)
    ? JSON.parse(readFileSync(metricsPath, 'utf8')).reachableCount ?? 0
    : 0;
  console.log(JSON.stringify({ mode: 'cve-precheck', reachableCount: pendingCount, spendUsd: 0 }));
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
