import { defineConfig, devices } from '@playwright/test';

// Pixel snapshots are Chromium only: each engine draws text and WebGL slightly differently, so one baseline set cannot fit all three.
// The other tests run on every engine. A test that needs something one engine lacks says so in the test file.
const visual = /visual\.test\.ts/;

export default defineConfig({
  testDir: 'e2e',
  // Keep the baseline names as they were before there were projects (only Chromium has baselines).
  snapshotPathTemplate: '{testDir}/{testFilePath}-snapshots/{arg}-{platform}{ext}',
  // E2E_PORT moves the server when another app already holds 4173.
  webServer: { command: `pnpm build && pnpm preview --port ${process.env.E2E_PORT ?? 4173}`, port: Number(process.env.E2E_PORT ?? 4173), reuseExistingServer: false },
  use: {
    baseURL: `http://localhost:${process.env.E2E_PORT ?? 4173}`,
    trace: 'retain-on-failure'
  },
  projects: [
    {
      name: 'chromium',
      // CI downloads Chromium. Locally, use the installed Chrome so no download is needed.
      use: { ...devices['Desktop Chrome'], channel: process.env.CI ? undefined : 'chrome' }
    },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, testIgnore: visual },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, testIgnore: visual }
  ]
});
