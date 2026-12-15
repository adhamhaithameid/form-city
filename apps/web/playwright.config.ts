import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'e2e',
  webServer: { command: 'pnpm build && pnpm preview --port 4173', port: 4173, reuseExistingServer: false },
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'retain-on-failure',
    // CI downloads Chromium. Locally, use the installed Chrome so no download is needed.
    channel: process.env.CI ? undefined : 'chrome'
  }
});
