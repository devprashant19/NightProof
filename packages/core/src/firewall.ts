export type AgentRole =
  | 'ShiftCommander'
  | 'ReachabilityScout'
  | 'ReproArchitect'
  | 'TirionSurgeon'
  | 'GatekeeperVerifier'
  | 'SocietyDebate';

export type CapabilityAction =
  | 'osv:query'
  | 'ghsa:query'
  | 'sonar:read'
  | 'sonar:gate'
  | 'ast:trace'
  | 'git:worktree'
  | 'git:push_draft_pr'
  | 'tirion:ask'
  | 'tirion:build_sandboxed'
  | 'tirion:review'
  | 'test:execute'
  | 'proof:emit'
  | 'memory:write';

const CAPABILITY_TABLE: Record<AgentRole, ReadonlySet<CapabilityAction>> = {
  ShiftCommander: new Set([
    'git:worktree',
    'memory:write',
    'sonar:read',
  ]),
  ReachabilityScout: new Set([
    'osv:query',
    'ghsa:query',
    'sonar:read',
    'ast:trace',
    'tirion:ask',
    'memory:write',
  ]),
  ReproArchitect: new Set([
    'git:worktree',
    'ast:trace',
    'tirion:ask',
    'test:execute',
  ]),
  TirionSurgeon: new Set([
    'tirion:build_sandboxed',
    'test:execute',
    'sonar:read',
  ]),
  GatekeeperVerifier: new Set([
    'sonar:read',
    'sonar:gate',
    'tirion:review',
    'test:execute',
    'proof:emit',
    'git:push_draft_pr',
    'memory:write',
  ]),
  SocietyDebate: new Set(['ast:trace', 'osv:query', 'memory:write']),
};

export class CapabilityDeniedError extends Error {
  constructor(role: AgentRole, action: CapabilityAction) {
    super(`Default-deny firewall blocked ${role} from executing ${action}`);
    this.name = 'CapabilityDeniedError';
  }
}

/**
 * Default-deny syscall/tool capability firewall enforcing least privilege per agent role.
 */
export function assertCapability(role: AgentRole, action: CapabilityAction): void {
  const allowed = CAPABILITY_TABLE[role];
  if (!allowed?.has(action)) {
    throw new CapabilityDeniedError(role, action);
  }
}

export function listCapabilities(role: AgentRole): CapabilityAction[] {
  return [...CAPABILITY_TABLE[role]];
}

export function getCapabilityMatrix(): Record<AgentRole, CapabilityAction[]> {
  return {
    ShiftCommander: listCapabilities('ShiftCommander'),
    ReachabilityScout: listCapabilities('ReachabilityScout'),
    ReproArchitect: listCapabilities('ReproArchitect'),
    TirionSurgeon: listCapabilities('TirionSurgeon'),
    GatekeeperVerifier: listCapabilities('GatekeeperVerifier'),
    SocietyDebate: listCapabilities('SocietyDebate'),
  };
}
