import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { canonicalJson, sha256Hex } from '@nightproof/core';
import type { CycloneDxVexDocument } from './vex-exporter.js';

export interface VexComplianceBundle {
  protocol: 'nightproof-vex-bundle/v1';
  generatedAt: string;
  repositoryCount: number;
  totalSilencedAdvisories: number;
  verifiedSignatureCount: number;
  documents: CycloneDxVexDocument[];
  bundleDigest: string;
}

/**
 * Aggregate signed per-repository CycloneDX VEX 1.6 documents from disk,
 * verifying each document's SHA-256 signature and sealing with an aggregate digest.
 */
export function buildVexComplianceBundle(vexDir: string): VexComplianceBundle {
  const files = existsSync(vexDir)
    ? readdirSync(vexDir)
        .filter((f) => f.endsWith('.cdx.json'))
        .sort((a, b) => a.localeCompare(b))
    : [];

  const documents: CycloneDxVexDocument[] = [];
  let verifiedSignatureCount = 0;
  let totalSilencedAdvisories = 0;

  for (const file of files) {
    try {
      const parsed = JSON.parse(readFileSync(join(vexDir, file), 'utf8')) as CycloneDxVexDocument;
      if (parsed.bomFormat !== 'CycloneDX' || !Array.isArray(parsed.vulnerabilities)) {
        continue;
      }
      const { signature, ...unsigned } = parsed;
      if (signature?.algorithm === 'SHA-256' && signature.value === sha256Hex(canonicalJson(unsigned))) {
        verifiedSignatureCount += 1;
      }
      totalSilencedAdvisories += parsed.vulnerabilities.length;
      documents.push(parsed);
    } catch {
      // Skip unreadable or malformed JSON files
    }
  }

  const core = {
    protocol: 'nightproof-vex-bundle/v1' as const,
    generatedAt: new Date().toISOString(),
    repositoryCount: documents.length,
    totalSilencedAdvisories,
    verifiedSignatureCount,
    documents,
  };

  return {
    ...core,
    bundleDigest: sha256Hex(canonicalJson(core)),
  };
}
