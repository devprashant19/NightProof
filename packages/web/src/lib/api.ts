export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, '') ?? 'http://localhost:4000';

export async function fetchApi<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    cache: 'no-store',
    ...init,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API ${path} failed (${res.status}): ${text.slice(0, 200)}`);
  }
  return (await res.json()) as T;
}

export function formatUsd(n: number | undefined | null): string {
  return `$${(n ?? 0).toFixed(4)}`;
}

export function shortHash(h: string | null | undefined, len = 12): string {
  if (!h) return 'none';
  return h.length <= len ? h : `${h.slice(0, len)}...`;
}
