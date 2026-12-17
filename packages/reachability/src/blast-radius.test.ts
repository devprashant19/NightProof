import { describe, expect, it } from 'vitest';
import { computeBlastRadius } from './blast-radius.js';

describe('computeBlastRadius', () => {
  it('clamps coverage below 1.0 and scales linearly with complexity and fan-in', () => {
    const zeroCov = computeBlastRadius({
      impactedFiles: 2,
      astFanIn: 3,
      sonarComplexity: 4,
      coverageRatio: 0,
    });
    expect(zeroCov.score).toBe(24);

    const clamped = computeBlastRadius({
      impactedFiles: 2,
      astFanIn: 3,
      sonarComplexity: 4,
      coverageRatio: 1.5,
    });
    expect(clamped.coverageRatio).toBe(0.99);
    expect(clamped.score).toBeGreaterThan(0);
  });
});
