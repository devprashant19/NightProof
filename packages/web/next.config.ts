import type { NextConfig } from 'next';

const DEFAULT_API_PROXY_ORIGIN = 'https://34.67.249.73.sslip.io';

export function resolveApiProxyOrigin(
  env: Record<string, string | undefined> = process.env,
): string {
  return (
    env.NIGHTPROOF_API_PROXY_ORIGIN ??
    env.NEXT_PUBLIC_API_URL ??
    DEFAULT_API_PROXY_ORIGIN
  ).replace(/\/$/, '');
}

const nextConfig: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  async rewrites() {
    const proxyOrigin = resolveApiProxyOrigin();
    return [
      { source: '/api/:path*', destination: `${proxyOrigin}/api/:path*` },
      { source: '/metrics', destination: `${proxyOrigin}/metrics` },
    ];
  },
};

export default nextConfig;
