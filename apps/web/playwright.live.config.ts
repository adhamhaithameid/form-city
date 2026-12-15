import { defineConfig } from '@playwright/test';

// End to end against the real Worker (wrangler dev, local D1 and R2). No mocks.
export default defineConfig({
  testDir: 'e2e-live',
  webServer: [
    {
      command: 'pnpm --filter @form-city/worker exec wrangler d1 migrations apply DB --local && pnpm --filter @form-city/worker exec wrangler dev --local --port 8787',
      url: 'http://127.0.0.1:8787/api/health',
      reuseExistingServer: false,
      timeout: 120_000
    },
    { command: 'pnpm build && pnpm preview --port 4173', port: 4173, reuseExistingServer: false }
  ],
  use: { baseURL: 'http://localhost:4173', trace: 'retain-on-failure', channel: process.env.CI ? undefined : 'chrome' }
});
