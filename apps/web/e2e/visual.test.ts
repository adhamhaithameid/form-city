import { existsSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { open, waitForIdleCity } from './helpers';

// Visual tests (PLAN 12.3 criterion 7). Baselines are per platform (`-darwin`, `-linux`),
// because WebGL output differs between GPUs and drivers. Regenerate the Linux ones with
// `pnpm --filter @form-city/web test:e2e:visual:update` (Docker). See docs/WORKFLOW.md.
test.use({ viewport: { width: 1280, height: 800 }, colorScheme: 'light', reducedMotion: 'reduce' });

// A platform without a committed baseline skips instead of failing. Remove this once the -linux
// baselines are committed (run `pnpm --filter @form-city/web test:e2e:visual:update` with Docker).
const baseline = (name: string) => existsSync(new URL(`./visual.test.ts-snapshots/${name}-${process.platform}.png`, import.meta.url));

const shot = { maxDiffPixelRatio: 0.02, animations: 'disabled', caret: 'hide' } as const;

test('visual: city overview, day theme, sample dataset', async ({ page }) => {
  test.skip(!baseline('overview-day'), `no ${process.platform} baseline yet`);
  await open(page, '/app');
  await expect(page.getByTestId('theme-toggle')).toHaveAttribute('data-resolved', 'day');
  await waitForIdleCity(page);
  await expect(page).toHaveScreenshot('overview-day.png', shot);
});

test('visual: one building view, day theme, sample dataset', async ({ page }) => {
  test.skip(!baseline('building-day'), `no ${process.platform} baseline yet`);
  await open(page, '/app#district-1/question-2');
  await expect(page.getByTestId('theme-toggle')).toHaveAttribute('data-resolved', 'day');
  await expect(page.getByTestId('breadcrumbs').locator('li')).toHaveCount(3);
  await waitForIdleCity(page);
  await expect(page).toHaveScreenshot('building-day.png', shot);
});
