import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchApi, formatUsd, shortHash, subscribeTelemetrySource } from './api.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Mission Control API client utilities', () => {
  it('formats USD and truncates cryptographic digests safely', () => {
    expect(formatUsd(undefined)).toBe('$0.0000');
    expect(formatUsd(0.01234)).toBe('$0.0123');
    expect(shortHash(null)).toBe('none');
    expect(shortHash('abcdef123456')).toBe('abcdef123456');
    expect(shortHash('0123456789abcdef', 8)).toBe('01234567...');
  });

  it('tracks live telemetry source on successful fetch and throws on non-OK without snapshot', async () => {
    const seen: string[] = [];
    const unsubscribe = subscribeTelemetrySource((src) => seen.push(src));

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ status: 'ok', contract: { dataState: 'LIVE' } }),
      }),
    );

    const okRes = await fetchApi<{ status: string }>('/healthz');
    expect(okRes.status).toBe('ok');
    expect(seen).toContain('live');
    for (const state of ['RECORDED', 'SIMULATED', 'DEGRADED', 'UNAVAILABLE', undefined]) {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
        ok: true, json: async () => ({contract: {dataState: state}}),
      }));
      const report = vi.fn();
      await fetchApi('/api/handover', undefined, report);
      expect(report).toHaveBeenCalledWith(state?.toLowerCase() ?? 'api');
    }

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        text: async () => 'service unavailable',
      }),
    );

    await expect(fetchApi('/api/nonexistent')).rejects.toThrow('API /api/nonexistent failed (503)');
    unsubscribe();
  });
});
