import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { readFileSync } from 'node:fs';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  // A value comes from a .env file or from the process environment, so CI needs no file.
  const pub = (name: string) => loadEnv(mode, process.cwd(), 'PUBLIC_')[name] ?? process.env[name] ?? '';
  // The release number from the root package.json. Empty means the page shows no version.
  const appVersion: string = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')).version ?? '';
  return {
    // PUBLIC_API_URL: where the share Worker lives. Empty means the same origin (the dev server proxies /api).
    // PUBLIC_SENTRY_DSN, PUBLIC_POSTHOG_KEY, PUBLIC_POSTHOG_HOST: monitoring. Empty means fully off (docs/ops/monitoring.md).
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
      __API_URL__: JSON.stringify(pub('PUBLIC_API_URL')),
      __SENTRY_DSN__: JSON.stringify(pub('PUBLIC_SENTRY_DSN')),
      __POSTHOG_KEY__: JSON.stringify(pub('PUBLIC_POSTHOG_KEY')),
      __POSTHOG_HOST__: JSON.stringify(pub('PUBLIC_POSTHOG_HOST'))
    },
    plugins: [
      tailwindcss(),
      sveltekit({
        compilerOptions: {
          // Force runes mode for the project, except for libraries. Can be removed in svelte 6.
          runes: ({ filename }) => (filename.split(/[/\\]/).includes('node_modules') ? undefined : true)
        },
        // Static output for milestones 1-4 (docs/PLAN.md 3.3).
        // A fallback page serves the dynamic route /c/[shareId], which cannot be prerendered. Host rule: send unknown paths to 200.html.
        adapter: adapter({ fallback: '200.html' })
      })
    ],
    // In development the share Worker runs with `wrangler dev`.
    server: { proxy: { '/api': 'http://127.0.0.1:8787' } }
  };
});
