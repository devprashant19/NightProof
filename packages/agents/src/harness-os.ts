import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHarnessOs, type HarnessOs, type HarnessOsPlaneData } from '@future-agi/omega-core';

export interface GovernedHarnessSnapshot {
  durable: boolean;
  rootDir: string;
  artifactCount: number;
  planes: Record<string, HarnessOsPlaneData>;
  artifactIds: string[];
}

/**
 * F35 (Omega Cookbook 44): Wraps createHarnessOs({ rootDir }) to persist
 * process snapshots, SHA-256 content-addressed artifacts, hash-chained
 * memory events, and append-only promotion ledger entries on disk.
 */
export class GovernedProcessHarness {
  private readonly os: HarnessOs;

  private constructor(
    readonly rootDir: string,
    os: HarnessOs,
  ) {
    this.os = os;
  }

  static open(rootDir: string): GovernedProcessHarness {
    mkdirSync(rootDir, { recursive: true });
    const os = createHarnessOs({
      rootDir,
      rootLock: { takeOver: true },
    });
    return new GovernedProcessHarness(rootDir, os);
  }

  async persistProofArtifact(label: string, payload: Record<string, unknown>): Promise<{
    artifactId: string;
    sha256: string;
    verified: boolean;
  }> {
    if (!this.os.artifacts) {
      throw new Error('HarnessOs artifacts plane unavailable without durable rootDir');
    }
    const ref = await this.os.artifacts.put(JSON.stringify(payload, null, 2), {
      kind: 'proof',
      mediaType: 'application/json',
      label,
    });
    const verification = await this.os.artifacts.verify(ref);
    return {
      artifactId: ref.id,
      sha256: ref.sha256 ?? '',
      verified: verification.status === 'verified',
    };
  }

  async collectPlaneSnapshots(): Promise<GovernedHarnessSnapshot> {
    const [processes, memory, artifacts, promotions] = await Promise.all([
      this.os.osStateSources.processes(),
      this.os.osStateSources.memory(),
      this.os.osStateSources.artifacts(),
      this.os.osStateSources.promotions(),
    ]);
    const list = this.os.artifacts ? await this.os.artifacts.list() : [];
    return {
      durable: this.os.durable,
      rootDir: this.rootDir,
      artifactCount: list.length,
      artifactIds: list.map((a) => `sha256-${a.sha256}`),
      planes: { processes, memory, artifacts, promotions },
    };
  }

  getPersistenceFileCheck(): Record<string, boolean> {
    return {
      artifactsDir: existsSync(join(this.rootDir, 'artifacts')),
      memoryEventsLog: existsSync(join(this.rootDir, 'memory', 'events.jsonl')),
    };
  }

  close(): void {
    this.os.close();
  }
}
