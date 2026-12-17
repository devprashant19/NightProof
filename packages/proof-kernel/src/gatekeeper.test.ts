import { describe, expect, it } from 'vitest';
import { fetchSonarQualityGateStatus } from './gatekeeper.js';

describe('fetchSonarQualityGateStatus', () => {
  it('returns NONE cleanly when SONAR_TOKEN is unset', async () => {
    const prev = process.env.SONAR_TOKEN;
    delete process.env.SONAR_TOKEN;
    try {
      const res = await fetchSonarQualityGateStatus('devprashant19_NightProof');
      expect(res.status).toBe('NONE');
      expect(res.details).toContain('SONAR_TOKEN');
    } finally {
      if (prev) process.env.SONAR_TOKEN = prev;
    }
  });
});
