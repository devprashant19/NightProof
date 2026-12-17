import { describe, expect, it } from 'vitest';
import {
  CapabilityDeniedError,
  assertCapability,
  getCapabilityMatrix,
  listCapabilities,
} from './firewall.js';

describe('Default-Deny Capability Firewall', () => {
  it('enforces strict least-privilege boundaries across all 6 agent roles', () => {
    const matrix = getCapabilityMatrix();
    expect(Object.keys(matrix)).toHaveLength(6);

    expect(listCapabilities('ReachabilityScout')).toContain('osv:query');
    expect(() => assertCapability('ReachabilityScout', 'git:push_draft_pr')).toThrow(
      CapabilityDeniedError,
    );
    expect(() => assertCapability('ReproArchitect', 'proof:emit')).toThrow(
      CapabilityDeniedError,
    );
    expect(() => assertCapability('SocietyDebate', 'tirion:build_sandboxed')).toThrow(
      CapabilityDeniedError,
    );
  });
});
