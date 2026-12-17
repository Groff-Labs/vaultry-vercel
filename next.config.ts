import type { NextConfig } from 'next';
import { withWorkflow } from 'workflow/next';
import { BASE_PATH } from './lib/base-path';

const nextConfig: NextConfig = {
  // Served at app.vaultry.app/snap through Vaultry's CloudFront, and at
  // vaultry-snap.vercel.app/snap. withWorkflow passes this to the Workflow
  // runtime, so its queue and webhook URLs include it.
  basePath: BASE_PATH,
  async redirects() {
    // The bare vercel.app root has nothing under the base path.
    return [{ source: '/', destination: BASE_PATH, basePath: false, permanent: false }];
  },
  // The camera is for Snap's own pages only (the in-page photo capture);
  // microphone and location are never used, so they're off.
  async headers() {
    return [{ source: '/:path*', headers: [{ key: 'Permissions-Policy', value: 'camera=(self), microphone=(), geolocation=()' }] }];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

// Compiles "use workflow" and "use step" functions and serves the runtime's
// routes under /.well-known/workflow/.
export default withWorkflow(nextConfig);
