import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { validateOmegaSpecs } from './omega-specs.js';

describe('validateOmegaSpecs (Omega Cookbook 61)', () => {
  it('verifies all 5 portable Omega agent, workflow, eval, simulation, and optimize manifests', () => {
    const res = validateOmegaSpecs(process.cwd());
    expect(res.valid).toBe(true);
    expect(res.agentSpecValid).toBe(true);
    expect(res.workflowSpecValid).toBe(true);
    expect(res.filesChecked).toHaveLength(5);
    expect(res.missingFiles).toEqual([]);
    expect(res.simulationScenarios).toBeGreaterThanOrEqual(3);
    expect(res.evalCases).toBeGreaterThanOrEqual(4);
    expect(res.optimizationAccepted).toBe(true);

    const missing = validateOmegaSpecs(resolve(process.cwd(), 'nonexistent-dir-test'));
    expect(missing.valid).toBe(false);
    expect(missing.missingFiles).toHaveLength(5);
  });
});
