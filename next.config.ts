import type { NextConfig } from 'next';
import { readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const commit = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 8);

const nextConfig: NextConfig = {
  // W10: dropped `output: 'export'` — the AI Coach Brain needs a server route
  // (app/api/coach) to hold the ANTHROPIC_API_KEY, which static export can't do.
  // Vercel now deploys this as a normal Next app (SSR/serverless) automatically.
  // Overhaul: optimizer ON (static export is gone) so baked broadcast imagery
  // ships as AVIF/WebP with next/image blur placeholders.
  images: {
    formats: ['image/avif', 'image/webp'],
  },
  // Names the service worker's caches, so each release gets fresh ones.
  env: { NEXT_PUBLIC_BUILD_ID: commit ? `${version}-${commit}` : version },
  async headers() {
    return [{ source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] }];
  },
};

export default nextConfig;
