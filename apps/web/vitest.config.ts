import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vitest/config';

// The build-time globals from vite.config.ts. Empty means monitoring is off.
export default defineConfig({
  plugins: [svelte({ configFile: false })], // runes in .svelte.ts files
  define: { __APP_VERSION__: '""', __POLAR_ORG__: '""', __POLAR_BENEFIT__: '""', __POLAR_MONTH__: '""', __POLAR_YEAR__: '""', __POLAR_API__: '""', __DONATE_URL__: '""', __SENTRY_DSN__: '""', __POSTHOG_KEY__: '""', __POSTHOG_HOST__: '""' },
  test: {
    include: ['src/**/*.test.ts'], // e2e/ belongs to Playwright
    testTimeout: 60_000, // three tests calculate for some seconds; a busy computer makes them slow, not wrong
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/**/*.d.ts', 'src/service-worker/**'] /* offline.test.ts tests that one in a browser */,
      reporter: ['text-summary', 'json'],
      // Code that draws runs in the browser tests, so the total is low. It must not get lower.
      // The rules of the app (data, places, cameras, storage) run here, and each group has its own floor.
      thresholds: {
        lines: 56, statements: 59, functions: 79, branches: 65,
        'src/lib/{changelog,explorer,palette,telemetry}/**/*.ts': { lines: 95, statements: 93, branches: 84 },
        'src/lib/city/{boxes,crowd,dress,quality,styles,world}.ts': { lines: 95, statements: 95, functions: 95, branches: 90 },
        'src/lib/city/camera/*.ts': { lines: 94, statements: 90, functions: 92, branches: 80 },
        'src/lib/storage/saved.ts': { lines: 100, statements: 95, functions: 100, branches: 88 },
        'src/lib/world/models/*.ts': { lines: 100, functions: 100 }
      }
    }
  }
});
