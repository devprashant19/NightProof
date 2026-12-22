export const DEFAULT_API_PROXY_ORIGIN = 'https://34.67.249.73.sslip.io';

export function resolveApiProxyOrigin(
  env: Record<string, string | undefined> = process.env,
): string {
  return (
    env.NIGHTPROOF_API_PROXY_ORIGIN ??
    env.NEXT_PUBLIC_API_URL ??
    DEFAULT_API_PROXY_ORIGIN
  ).replace(/\/$/, '');
}

export function buildApiProxyRewrites(
  env: Record<string, string | undefined> = process.env,
): Array<{ source: string; destination: string }> {
  const proxyOrigin = resolveApiProxyOrigin(env);
  return [
    { source: '/api/:path*', destination: `${proxyOrigin}/api/:path*` },
    { source: '/metrics', destination: `${proxyOrigin}/metrics` },
  ];
}

export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? 'http://localhost:4000';

const apiStates = {
  LIVE: 'live', RECORDED: 'recorded', SIMULATED: 'simulated',
  DEGRADED: 'degraded', UNAVAILABLE: 'unavailable',
} as const;
export type TelemetrySource = 'connecting' | 'snapshot' | 'api' | typeof apiStates[keyof typeof apiStates];

function responseSource(payload: unknown): TelemetrySource {
  const state = (payload as {contract?: {dataState?: unknown}} | null)?.contract?.dataState;
  return typeof state === 'string' && Object.hasOwn(apiStates, state)
    ? apiStates[state as keyof typeof apiStates] : 'api';
}

let currentSource: TelemetrySource = 'connecting';
const sourceListeners = new Set<(source: TelemetrySource) => void>();

function setTelemetrySource(next: TelemetrySource) {
  if (currentSource === next) return;
  currentSource = next;
  for (const listener of sourceListeners) {
    listener(next);
  }
}

export function subscribeTelemetrySource(listener: (source: TelemetrySource) => void): () => void {
  sourceListeners.add(listener);
  listener(currentSource);
  return () => {
    sourceListeners.delete(listener);
  };
}

const SNAPSHOT_MAP: Record<string, string> = {
  '/api/state': '/snapshot/state.json',
  '/api/metrics/summary': '/snapshot/metrics.json',
  '/api/benchmark': '/snapshot/benchmark.json',
  '/api/handover': '/snapshot/handover.json',
  '/api/reachability': '/snapshot/reachability.json',
  '/api/surgery': '/snapshot/surgery.json',
  '/api/ledger': '/snapshot/ledger.json',
  '/api/ledger/verify': '/snapshot/ledger-verify.json',
  '/api/sarif': '/snapshot/sarif.json',
  '/api/vex/bundle': '/snapshot/vex-bundle.json',
  '/api/memory': '/snapshot/memory.json',
  '/api/ml': '/snapshot/ml.json',
  '/api/ablation': '/snapshot/ablation.json',
  '/api/telemetry': '/snapshot/telemetry-spans.json',
  '/api/telemetry/spans': '/snapshot/telemetry-spans.json',
  '/api/judge/verify': '/snapshot/judge-verify.json',
  '/api/governance': '/snapshot/governance.json',
  '/api/approvals': '/snapshot/approvals.json',
};

export async function fetchApi<T>(path: string, init?: RequestInit, onSource?: (source: TelemetrySource) => void): Promise<T> {
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      cache: 'no-store',
      ...init,
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`API ${path} failed (${res.status}): ${text.slice(0, 200)}`);
    }
    const value = (await res.json()) as T;
    const source = responseSource(value);
    setTelemetrySource(source);
    onSource?.(source);
    return value;
  } catch (err) {
    const isReadGet = !init?.method || init.method.toUpperCase() === 'GET';
    const fallback = isReadGet ? SNAPSHOT_MAP[path] : undefined;
    if (fallback && typeof window !== 'undefined') {
      const snapRes = await fetch(fallback, { cache: 'no-store' });
      if (snapRes.ok) {
        const value = (await snapRes.json()) as T;
        setTelemetrySource('snapshot');
        onSource?.('snapshot');
        return value;
      }
    }
    throw err;
  }
}

export function formatUsd(n: number | undefined | null): string {
  return `$${(n ?? 0).toFixed(4)}`;
}

export function shortHash(h: string | null | undefined, len = 12): string {
  if (!h) return 'none';
  return h.length <= len ? h : `${h.slice(0, len)}...`;
}
