import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

// In production Caddy sends /api/* straight to the API. Locally (and in CI) Next forwards it,
// so the browser always talks to one origin and the auth cookies stay first-party.
const apiInternal = process.env.API_INTERNAL_URL ?? 'http://localhost:4320';

const nextConfig: NextConfig = {
  output: 'standalone',
  poweredByHeader: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
  turbopack: {
    rules: {
      '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' },
    },
  },
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${apiInternal}/api/:path*` }];
  },
};

export default withNextIntl(nextConfig);
