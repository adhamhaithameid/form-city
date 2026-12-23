import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { readFileSync } from 'node:fs';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  // A value comes from a .env file or from the process environment, so CI needs no file.
  const pub = (name: string) => loadEnv(mode, process.cwd(), 'PUBLIC_')[name] ?? process.env[name] ?? '';
  // The release number from the root package.json. Empty means the page shows no version.
  const { version: appVersion = '' } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version?: string };
  return {
    // PUBLIC_SENTRY_DSN, PUBLIC_POSTHOG_KEY, PUBLIC_POSTHOG_HOST: monitoring. Empty means fully off (docs/ops/monitoring.md).
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
      // Payments and donations (docs/OWNER-GUIDE.md). None is a secret. Empty means that nothing about them shows.
      __POLAR_ORG__: JSON.stringify(pub('PUBLIC_POLAR_ORG')),
      __POLAR_BENEFIT__: JSON.stringify(pub('PUBLIC_POLAR_BENEFIT')),
      __POLAR_MONTH__: JSON.stringify(pub('PUBLIC_POLAR_MONTH')),
      __POLAR_YEAR__: JSON.stringify(pub('PUBLIC_POLAR_YEAR')),
      __POLAR_API__: JSON.stringify(pub('PUBLIC_POLAR_API')),
      __DONATE_URL__: JSON.stringify(pub('PUBLIC_DONATE_URL')),
      __SENTRY_DSN__: JSON.stringify(pub('PUBLIC_SENTRY_DSN')),
      __POSTHOG_KEY__: JSON.stringify(pub('PUBLIC_POSTHOG_KEY')),
      __POSTHOG_HOST__: JSON.stringify(pub('PUBLIC_POSTHOG_HOST'))
    },
    // @threlte/extras brings two decoders for packed models, 180 kB in all. This app makes its models in code, so it has no use for them.
    resolve: { alias: [{ find: /^three\/(addons|examples\/jsm)\/loaders\/(DRACOLoader|KTX2Loader)\.js$/, replacement: new URL('./src/lib/world/no-loader.ts', import.meta.url).pathname }] },
    plugins: [
      tailwindcss(),
      sveltekit({
        compilerOptions: {
          // Force runes mode for the project, except for libraries. Can be removed in svelte 6.
          runes: ({ filename }) => (filename.split(/[/\\]/).includes('node_modules') ? undefined : true)
        },
        // Static output for milestones 1-4 (docs/PLAN.md 3.3).
        adapter: adapter()
      })
    ]
  };
});
