import type { NightProofDb } from './db.js';

export interface SpendRecordInput {
  shiftId: string;
  jobId?: string | null;
  agentRole: string;
  provider: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  savedTokens?: number;
  usdCost: number;
  strategiesUsed?: string[];
}

export class BudgetExhaustedError extends Error {
  constructor(currentUsd: number, maxUsd: number, requestedUsd: number) {
    super(
      `Shared spend ledger exhausted: current=$${currentUsd.toFixed(4)}, requested=$${requestedUsd.toFixed(4)}, max=$${maxUsd.toFixed(4)}`,
    );
    this.name = 'BudgetExhaustedError';
  }
}

/**
 * Enforces a single shared hard dollar cap across the lead commander and all subagents.
 */
export class SharedSpendLedger {
  constructor(
    private readonly db: NightProofDb,
    private readonly shiftId: string,
    private readonly maxRunUsd: number,
  ) {}

  getTotalUsd(): number {
    const row = this.db.db
      .prepare('SELECT COALESCE(SUM(usd_cost), 0) AS total FROM cost_ledger WHERE shift_id = ?')
      .get(this.shiftId) as { total: number };
    return Number(row.total ?? 0);
  }

  getSavingsSummary(): {
    totalUsd: number;
    maxRunUsd: number;
    promptTokens: number;
    completionTokens: number;
    savedTokens: number;
    savingsPct: number;
  } {
    const row = this.db.db
      .prepare(`
        SELECT
          COALESCE(SUM(usd_cost), 0) AS total_usd,
          COALESCE(SUM(prompt_tokens), 0) AS prompt_tokens,
          COALESCE(SUM(completion_tokens), 0) AS completion_tokens,
          COALESCE(SUM(saved_tokens), 0) AS saved_tokens
        FROM cost_ledger WHERE shift_id = ?
      `)
      .get(this.shiftId) as {
      total_usd: number;
      prompt_tokens: number;
      completion_tokens: number;
      saved_tokens: number;
    };
    const grossInput = row.prompt_tokens + row.saved_tokens;
    const savingsPct = grossInput > 0 ? (row.saved_tokens / grossInput) * 100 : 0;
    return {
      totalUsd: Number(row.total_usd.toFixed(6)),
      maxRunUsd: this.maxRunUsd,
      promptTokens: row.prompt_tokens,
      completionTokens: row.completion_tokens,
      savedTokens: row.saved_tokens,
      savingsPct: Number(savingsPct.toFixed(2)),
    };
  }

  assertCanSpend(estimatedUsd: number): void {
    const current = this.getTotalUsd();
    if (current + estimatedUsd > this.maxRunUsd) {
      this.db.db
        .prepare("UPDATE shift_runs SET status = 'halted_budget' WHERE shift_id = ?")
        .run(this.shiftId);
      throw new BudgetExhaustedError(current, this.maxRunUsd, estimatedUsd);
    }
  }

  record(input: SpendRecordInput): void {
    this.db.transaction(() => {
      const current = this.getTotalUsd();
      if (current + input.usdCost > this.maxRunUsd) {
        this.db.db
          .prepare("UPDATE shift_runs SET status = 'halted_budget' WHERE shift_id = ?")
          .run(this.shiftId);
        throw new BudgetExhaustedError(current, this.maxRunUsd, input.usdCost);
      }
      const entryId = `cost-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
      const now = new Date().toISOString();
      this.db.db
        .prepare(`
          INSERT INTO cost_ledger (
            entry_id, shift_id, job_id, agent_role, provider, model,
            prompt_tokens, completion_tokens, saved_tokens, usd_cost,
            strategies_used_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          entryId,
          input.shiftId,
          input.jobId ?? null,
          input.agentRole,
          input.provider,
          input.model,
          input.promptTokens,
          input.completionTokens,
          input.savedTokens ?? 0,
          input.usdCost,
          JSON.stringify(input.strategiesUsed ?? []),
          now,
        );

      const summary = this.getSavingsSummary();
      this.db.db
        .prepare('UPDATE shift_runs SET total_usd = ?, token_savings_pct = ? WHERE shift_id = ?')
        .run(summary.totalUsd, summary.savingsPct, input.shiftId);
    });
  }
}
