import type { SharedSpendLedger } from './budget.js';

export type ProviderKind = 'gemini' | 'groq' | 'openrouter';

export interface ModelEndpoint {
  provider: ProviderKind;
  model: string;
  inputPerMillionUsd: number;
  outputPerMillionUsd: number;
}

export interface PromptVersionMeta {
  promptId: string;
  version: string;
  templateHash: string;
}

export interface ChatCompletionRequest {
  role: string;
  jobId?: string;
  systemPrompt: string;
  userPrompt: string;
  promptMeta?: PromptVersionMeta;
  temperature?: number;
  maxTokens?: number;
  preferredChain?: ModelEndpoint[];
}

export interface ChatCompletionResult {
  text: string;
  provider: ProviderKind;
  model: string;
  promptTokens: number;
  completionTokens: number;
  usdCost: number;
  attempts: number;
}

export const DEFAULT_ROLE_CHAINS: Record<string, ModelEndpoint[]> = {
  ReachabilityScout: [
    { provider: 'gemini', model: 'gemini-2.5-flash', inputPerMillionUsd: 0.3, outputPerMillionUsd: 2.5 },
    { provider: 'groq', model: 'llama-3.3-70b-versatile', inputPerMillionUsd: 0, outputPerMillionUsd: 0 },
    { provider: 'openrouter', model: 'openrouter/free', inputPerMillionUsd: 0, outputPerMillionUsd: 0 },
  ],
  TirionSurgeon: [
    { provider: 'gemini', model: 'gemini-2.5-pro', inputPerMillionUsd: 1.25, outputPerMillionUsd: 10 },
    { provider: 'gemini', model: 'gemini-2.5-flash', inputPerMillionUsd: 0.3, outputPerMillionUsd: 2.5 },
    { provider: 'openrouter', model: 'openrouter/free', inputPerMillionUsd: 0, outputPerMillionUsd: 0 },
  ],
  GatekeeperVerifier: [
    { provider: 'groq', model: 'llama-3.3-70b-versatile', inputPerMillionUsd: 0, outputPerMillionUsd: 0 },
    { provider: 'openrouter', model: 'openrouter/free', inputPerMillionUsd: 0, outputPerMillionUsd: 0 },
    { provider: 'gemini', model: 'gemini-2.5-flash', inputPerMillionUsd: 0.3, outputPerMillionUsd: 2.5 },
  ],
};

function estimateUsd(ep: ModelEndpoint, inTok: number, outTok: number): number {
  return (
    (inTok / 1_000_000) * ep.inputPerMillionUsd +
    (outTok / 1_000_000) * ep.outputPerMillionUsd
  );
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function invokeEndpoint(
  ep: ModelEndpoint,
  req: ChatCompletionRequest,
): Promise<{ text: string; promptTokens: number; completionTokens: number }> {
  if (ep.provider === 'gemini') {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) throw new Error('GEMINI_API_KEY is not set');
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${ep.model}:generateContent?key=${apiKey}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: req.systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: req.userPrompt }] }],
        generationConfig: {
          temperature: req.temperature ?? 0.1,
          maxOutputTokens: req.maxTokens ?? 4096,
        },
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      const err = new Error(`Gemini HTTP ${res.status}: ${body.slice(0, 300)}`);
      (err as Error & { status?: number }).status = res.status;
      throw err;
    }
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    };
    const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
    return {
      text,
      promptTokens: json.usageMetadata?.promptTokenCount ?? Math.ceil(req.userPrompt.length / 4),
      completionTokens: json.usageMetadata?.candidatesTokenCount ?? Math.ceil(text.length / 4),
    };
  }

  const isGroq = ep.provider === 'groq';
  const apiKey = isGroq ? process.env.GROQ_API_KEY : process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error(`${isGroq ? 'GROQ_API_KEY' : 'OPENROUTER_API_KEY'} is not set`);
  }
  const url = isGroq
    ? 'https://api.groq.com/openai/v1/chat/completions'
    : 'https://openrouter.ai/api/v1/chat/completions';

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'User-Agent': 'NightProof/1.0',
    },
    body: JSON.stringify({
      model: ep.model,
      temperature: req.temperature ?? 0.1,
      max_tokens: req.maxTokens ?? 4096,
      messages: [
        { role: 'system', content: req.systemPrompt },
        { role: 'user', content: req.userPrompt },
      ],
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    const err = new Error(`${ep.provider} HTTP ${res.status}: ${body.slice(0, 300)}`);
    (err as Error & { status?: number }).status = res.status;
    throw err;
  }
  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  const text = json.choices?.[0]?.message?.content ?? '';
  return {
    text,
    promptTokens: json.usage?.prompt_tokens ?? Math.ceil(req.userPrompt.length / 4),
    completionTokens: json.usage?.completion_tokens ?? Math.ceil(text.length / 4),
  };
}

/**
 * Resilient multi-provider LLM router with 429/503 exponential backoff,
 * cross-provider failover, and shared hard-cap spend enforcement.
 */
export class ResilientModelRouter {
  constructor(
    private readonly spendLedger: SharedSpendLedger,
    private readonly shiftId: string,
  ) {}

  async complete(req: ChatCompletionRequest): Promise<ChatCompletionResult> {
    this.spendLedger.assertCanSpend(0.01);
    const chain =
      req.preferredChain ??
      DEFAULT_ROLE_CHAINS[req.role] ??
      DEFAULT_ROLE_CHAINS.ReachabilityScout!;

    const errors: string[] = [];
    let attempts = 0;

    for (const ep of chain) {
      for (let retry = 0; retry < 2; retry += 1) {
        attempts += 1;
        try {
          const out = await invokeEndpoint(ep, req);
          const usdCost = estimateUsd(ep, out.promptTokens, out.completionTokens);
          this.spendLedger.record({
            shiftId: this.shiftId,
            jobId: req.jobId,
            agentRole: req.role,
            provider: ep.provider,
            model: ep.model,
            promptTokens: out.promptTokens,
            completionTokens: out.completionTokens,
            usdCost,
          });
          return {
            text: out.text,
            provider: ep.provider,
            model: ep.model,
            promptTokens: out.promptTokens,
            completionTokens: out.completionTokens,
            usdCost,
            attempts,
          };
        } catch (err) {
          const status = (err as { status?: number }).status;
          errors.push(`${ep.provider}/${ep.model}: ${(err as Error).message}`);
          if (status === 429 || status === 503 || status === 502) {
            await sleep(400 * (retry + 1) + Math.floor(Math.random() * 250));
            continue;
          }
          break;
        }
      }
    }

    throw new Error(`All model endpoints failed (${attempts} attempts): ${errors.join(' | ')}`);
  }
}
