import js from '@eslint/js';
import svelte from 'eslint-plugin-svelte';
import globals from 'globals';
import ts from 'typescript-eslint';

export default ts.config(
  { ignores: ['**/node_modules/', '**/.svelte-kit/', '**/build/', '**/dist/', '**/coverage/', '**/.wrangler/', 'prototype/', 'graphify-out/', 'floorplan/', '.remember/', '.claude/', '.beads/', 'ownership-map-out/', 'docs/session-logs/'] },
  js.configs.recommended,
  ...ts.configs.recommended,
  ...svelte.configs['flat/recommended'],
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  { files: ['**/*.svelte', '**/*.svelte.ts'], languageOptions: { parserOptions: { parser: ts.parser } } },
  // CLAUDE.md rules as lint: pure packages stay free of rendering and DOM code.
  {
    files: ['packages/core/**/*.ts', 'packages/city/**/*.ts'],
    languageOptions: { globals: { ...Object.fromEntries(Object.keys({ ...globals.browser }).map((k) => [k, 'off'])), ...globals.es2023 } },
    rules: {
      'no-restricted-imports': ['error', { patterns: ['three', 'three/*', '@threlte/*', 'svelte', 'svelte/*', '@sveltejs/*'] }],
      'no-restricted-globals': ['error', 'window', 'document', 'navigator', 'localStorage', 'indexedDB']
    }
  },
  // City generation must be deterministic.
  {
    files: ['packages/city/**/*.ts'],
    rules: {
      'no-restricted-properties': ['error', { object: 'Math', property: 'random', message: 'Use the seeded RNG (mulberry32).' }]
    }
  }
);
