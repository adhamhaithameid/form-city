import { defineConfig, devices } from '@playwright/test';

// Pixel snapshots are Chromium only: each engine draws text and WebGL slightly differently, so one baseline set cannot fit all three.
// The other tests run on every engine. A test that needs something one engine lacks says so in the test file.
const visual = /visual\.test\.ts/;
// Real phone settings: touch, a small screen, and a phone browser.
const phone = /phone\.test\.ts/;

// E2E_PORT moves the server when another app already holds 4173.
const port = Number(process.env.E2E_PORT ?? 4173);

// E2E_SOFTWARE=1 draws with the processor, like the CI computers. Use it to repeat a CI failure on your own computer.
const software = process.env.E2E_SOFTWARE ? { launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } } : {};

export default defineConfig({
  testDir: 'e2e',
  // Under a full run on a small machine, cold page loads pass 30 s (fc-tbe). Tests are quick on their own.
  timeout: process.env.CI || process.env.E2E_SOFTWARE ? 120_000 : 60_000,
  // How long a check waits for the app to react. A computer with no graphics card needs longer. The checks are the same.
  expect: { timeout: process.env.CI || process.env.E2E_SOFTWARE ? 15_000 : 5_000 },
  // Keep the baseline names as they were before there were projects (only Chromium has baselines).
  snapshotPathTemplate: '{testDir}/{testFilePath}-snapshots/{arg}-{platform}{ext}',
  // CI merges the blobs of all jobs into one report.
  reporter: process.env.CI ? [['blob'], ['github']] : 'list',
  // E2E_BUILT: test the build folder as it is. CI builds the site once and tests that in every browser.
  webServer: { command: `${process.env.E2E_BUILT ? '' : 'pnpm build && '}pnpm preview --port ${port}`, port, reuseExistingServer: false },
  use: {
    serviceWorkers: 'block', // each test sees the files of the server. offline.test.ts turns it on
    baseURL: `http://localhost:${port}`,
    trace: 'retain-on-failure'
  },
  projects: [
    {
      name: 'chromium',
      // CI downloads Chromium. Locally, use the installed Chrome so no download is needed.
      use: { ...devices['Desktop Chrome'], ...software, channel: process.env.CI ? undefined : 'chrome' },
      testIgnore: phone
    },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] }, testIgnore: [visual, phone] },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, testIgnore: [visual, phone] },
    { name: 'phone-chrome', use: { ...devices['Pixel 7'], ...software, channel: process.env.CI ? undefined : 'chrome' }, testMatch: phone },
    { name: 'phone-safari', use: { ...devices['iPhone 15'] }, testMatch: phone }
  ]
});
