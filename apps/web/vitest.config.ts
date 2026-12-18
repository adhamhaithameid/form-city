import { defineConfig } from 'vitest/config';

// The build-time globals from vite.config.ts. Empty means monitoring is off.
export default defineConfig({
  define: { __APP_VERSION__: '""', __API_URL__: '""', __SENTRY_DSN__: '""', __POSTHOG_KEY__: '""', __POSTHOG_HOST__: '""' },
  test: { include: ['src/**/*.test.ts'] } // e2e/ belongs to Playwright
});
