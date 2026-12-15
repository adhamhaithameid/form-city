import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => ({
  // PUBLIC_API_URL: where the share Worker lives. Empty means the same origin (the dev server proxies /api).
  define: { __API_URL__: JSON.stringify(loadEnv(mode, process.cwd(), 'PUBLIC_').PUBLIC_API_URL ?? process.env.PUBLIC_API_URL ?? '') },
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
}));
