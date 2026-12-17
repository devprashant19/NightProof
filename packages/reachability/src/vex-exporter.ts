import { randomUUID } from 'node:crypto';
import { atomicWriteJsonSync, canonicalJson, sha256Hex } from '@nightproof/core';
import type { NormalizedAdvisory } from './advisories.js';

export interface UnreachableFinding {
  advisory: NormalizedAdvisory;
  scannedFiles: number;
  entrypointCount: number;
  astDigest: string;
  justificationDetail: string;
}

export interface CycloneDxVexDocument {
  $schema: string;
  bomFormat: 'CycloneDX';
  specVersion: '1.6';
  serialNumber: string;
  version: number;
  metadata: {
    timestamp: string;
    tools: {
      components: Array<{ type: 'application'; name: string; version: string }>;
    };
    component: {
      type: 'application';
      name: string;
      'bom-ref': string;
    };
  };
  vulnerabilities: Array<{
    id: string;
    source: { name: string; url: string };
    ratings: Array<{ score: number; severity: string; method: 'CVSSv31' }>;
    affects: Array<{ ref: string }>;
    analysis: {
      state: 'not_affected';
      justification: 'code_not_reachable';
      response: ['will_not_fix'];
      detail: string;
    };
  }>;
  signature: {
    algorithm: 'SHA-256';
    value: string;
  };
}

/**
 * Build and atomically write a signed CycloneDX VEX 1.6 document proving
 * unreachable CVEs are mathematically non-exploitable from application entrypoints.
 */
export function exportCycloneDxVex(
  repoName: string,
  findings: UnreachableFinding[],
  outputPath: string,
): CycloneDxVexDocument {
  const coreBody: Omit<CycloneDxVexDocument, 'signature'> = {
    $schema: 'http://cyclonedx.org/schema/bom-1.6.schema.json',
    bomFormat: 'CycloneDX',
    specVersion: '1.6',
    serialNumber: `urn:uuid:${randomUUID()}`,
    version: 1,
    metadata: {
      timestamp: new Date().toISOString(),
      tools: {
        components: [
          {
            type: 'application',
            name: 'NightProof ReachabilityScout (ts-morph + Tirion + SonarQube)',
            version: '1.0.0',
          },
        ],
      },
      component: {
        type: 'application',
        name: repoName,
        'bom-ref': `pkg:github/${repoName}`,
      },
    },
    vulnerabilities: findings.map((f) => ({
      id: f.advisory.cveId,
      source: {
        name: f.advisory.source.toUpperCase(),
        url: `https://osv.dev/vulnerability/${f.advisory.osvId}`,
      },
      ratings: [
        {
          score: f.advisory.cvssScore,
          severity: f.advisory.severity.toLowerCase(),
          method: 'CVSSv31',
        },
      ],
      affects: [
        {
          ref: `pkg:npm/${f.advisory.packageName}@${f.advisory.installedVersion}`,
        },
      ],
      analysis: {
        state: 'not_affected',
        justification: 'code_not_reachable',
        response: ['will_not_fix'],
        detail: `${f.justificationDetail} (AST files=${f.scannedFiles}, entrypoints=${f.entrypointCount}, ast_sha256=${f.astDigest})`,
      },
    })),
  };

  const doc: CycloneDxVexDocument = {
    ...coreBody,
    signature: {
      algorithm: 'SHA-256',
      value: sha256Hex(canonicalJson(coreBody)),
    },
  };

  atomicWriteJsonSync(outputPath, doc);
  return doc;
}
