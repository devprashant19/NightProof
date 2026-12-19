import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  validateAgentSpec,
  validateAgentWorkflow,
  type AgentWorkflow,
} from '@future-agi/omega-core';

export interface OmegaSpecAuditResult {
  valid: boolean;
  filesChecked: string[];
  missingFiles: string[];
  simulationScenarios: number;
  evalCases: number;
  optimizationAccepted: boolean;
  agentSpecValid: boolean;
  workflowSpecValid: boolean;
}

/**
 * F36 (Omega Cookbook 61): Validate portable Omega v1.x agent, workflow, eval,
 * simulation, and optimization JSON specs cleanly with native omega-core schema checks.
 */
export function validateOmegaSpecs(rootDir: string): OmegaSpecAuditResult {
  const required = [
    'omega.agent.json',
    'omega.workflow.json',
    'omega.eval.json',
    'omega.simulation.json',
    'omega.optimize.json',
  ];

  const filesChecked: string[] = [];
  const missingFiles: string[] = [];
  const parsed: Record<string, Record<string, unknown>> = {};

  for (const rel of required) {
    const abs = join(rootDir, rel);
    if (!existsSync(abs)) {
      missingFiles.push(rel);
      continue;
    }
    try {
      parsed[rel] = JSON.parse(readFileSync(abs, 'utf8')) as Record<string, unknown>;
      filesChecked.push(rel);
    } catch {
      missingFiles.push(rel);
    }
  }

  const agentCheck = parsed['omega.agent.json']
    ? validateAgentSpec(parsed['omega.agent.json']).ok
    : false;
  const workflowIssues = parsed['omega.workflow.json']
    ? validateAgentWorkflow(parsed['omega.workflow.json'] as unknown as AgentWorkflow)
    : [{ severity: 'error' }];
  const workflowCheck = workflowIssues.every((i) => i.severity !== 'error');

  const simArr = Array.isArray(parsed['omega.simulation.json']?.scenarios)
    ? (parsed['omega.simulation.json']!.scenarios as unknown[])
    : [];
  const evalArr = Array.isArray(parsed['omega.eval.json']?.cases)
    ? (parsed['omega.eval.json']!.cases as unknown[])
    : [];
  const optRun = parsed['omega.optimize.json']?.lastOptimizationRun as
    | { accepted?: boolean }
    | undefined;
  const optAccepted = optRun?.accepted === true;

  return {
    valid:
      missingFiles.length === 0 &&
      agentCheck &&
      workflowCheck &&
      simArr.length >= 3 &&
      evalArr.length >= 4 &&
      optAccepted,
    filesChecked,
    missingFiles,
    simulationScenarios: simArr.length,
    evalCases: evalArr.length,
    optimizationAccepted: optAccepted,
    agentSpecValid: agentCheck,
    workflowSpecValid: workflowCheck,
  };
}
