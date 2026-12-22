import type { NextConfig } from 'next';

const apiOrigin = (process.env.NIGHTPROOF_API_PROXY_ORIGIN ?? process.env.NEXT_PUBLIC_API_URL ?? 'https://34.67.249.73.sslip.io').replace(/\/$/, '');

const nextConfig: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  rewrites: async () => [
    { source: '/api/:path*', destination: `${apiOrigin}/api/:path*` },
    { source: '/metrics', destination: `${apiOrigin}/metrics` },
  ],
};

export default nextConfig;
