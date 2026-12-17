import type { NightProofDb } from '@nightproof/core';

export interface Sarif210Report {
  $schema: string;
  version: '2.1.0';
  runs: Array<{
    tool: {
      driver: {
        name: string;
        informationUri: string;
        version: string;
        rules: Array<{
          id: string;
          name: string;
          shortDescription: { text: string };
        }>;
      };
    };
    results: Array<{
      ruleId: string;
      level: 'error' | 'warning' | 'note';
      message: { text: string };
      locations: Array<{
        physicalLocation: {
          artifactLocation: { uri: string };
          region: { startLine: number };
        };
      }>;
    }>;
  }>;
}

function mapCvssToLevel(cvss: number): 'error' | 'warning' | 'note' {
  if (cvss >= 7.0) return 'error';
  if (cvss >= 4.0) return 'warning';
  return 'note';
}

function mapSeverityToLevel(sev: string): 'error' | 'warning' | 'note' {
  const upper = sev.toUpperCase();
  if (upper === 'CRITICAL' || upper === 'BLOCKER' || upper === 'HIGH') return 'error';
  if (upper === 'MEDIUM' || upper === 'MAJOR') return 'warning';
  return 'note';
}

/**
 * Generate a standard SARIF 2.1.0 security & quality compliance report directly
 * from real reachable CVE jobs and Sonar Vortex audit records in SQLite.
 */
export function buildSarifReport(db: NightProofDb, shiftId?: string): Sarif210Report {
  const jobs = db.listJobs(shiftId).filter((j) => j.reachable === 1);
  const audits = db.listVortexAudits();

  const rulesMap = new Map<string, { id: string; name: string; shortDescription: { text: string } }>();
  const results: Sarif210Report['runs'][number]['results'] = [];

  for (const job of jobs) {
    rulesMap.set(job.cve_id, {
      id: job.cve_id,
      name: `ReachableCVE_${job.package}`,
      shortDescription: {
        text: `${job.cve_id} in ${job.package}@${job.installed_version} (CVSS ${job.cvss})`,
      },
    });
    results.push({
      ruleId: job.cve_id,
      level: mapCvssToLevel(job.cvss),
      message: {
        text: `[${job.stage}] ${job.cve_id} (${job.package}@${job.installed_version}) -> ${job.fixed_version ?? 'manual-review'}`,
      },
      locations: [
        {
          physicalLocation: {
            artifactLocation: { uri: `${job.repo}/package.json` },
            region: { startLine: 1 },
          },
        },
      ],
    });
  }

  for (const audit of audits) {
    rulesMap.set(audit.rule_key, {
      id: audit.rule_key,
      name: audit.rule_key,
      shortDescription: { text: `Sonar Vortex (${audit.phase}) rule ${audit.rule_key}` },
    });
    results.push({
      ruleId: audit.rule_key,
      level: mapSeverityToLevel(audit.severity),
      message: {
        text: `Sonar Vortex [${audit.phase}] ${audit.rule_key} (${audit.severity})`,
      },
      locations: [
        {
          physicalLocation: {
            artifactLocation: { uri: audit.file_path || 'src/index.ts' },
            region: { startLine: 1 },
          },
        },
      ],
    });
  }

  return {
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    version: '2.1.0',
    runs: [
      {
        tool: {
          driver: {
            name: 'NightProof',
            informationUri: 'https://github.com/devprashant19/NightProof',
            version: '1.0.0',
            rules: [...rulesMap.values()],
          },
        },
        results,
      },
    ],
  };
}
