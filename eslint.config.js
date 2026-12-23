import js from '@eslint/js';
import svelte from 'eslint-plugin-svelte';
import globals from 'globals';
import ts from 'typescript-eslint';

export default ts.config(
  { ignores: ['**/node_modules/', '**/.svelte-kit/', '**/build/', '**/dist/', '**/coverage/', '**/reports/', '**/.stryker-tmp/', '**/playwright-report/', '**/blob-report/', '**/.wrangler/', 'prototype/', 'graphify-out/', 'floorplan/', '.remember/', '.claude/', '.beads/', 'ownership-map-out/', 'docs/session-logs/'] },
  js.configs.recommended,
  ...ts.configs.recommended,
  ...svelte.configs['flat/recommended'],
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  { files: ['**/*.svelte', '**/*.svelte.ts'], languageOptions: { parserOptions: { parser: ts.parser } } },
  // No `any`, in any form, in code that ships. Types also check promises and useless conditions. (.svelte files: svelte-check and no-explicit-any.)
  ...ts.configs.strictTypeChecked.map((c) => ({ ...c, files: ['packages/*/src/**/*.ts', 'apps/web/src/**/*.ts'], ignores: ['**/*.test.ts'] })),
  {
    files: ['packages/*/src/**/*.ts', 'apps/web/src/**/*.ts'],
    ignores: ['**/*.test.ts'],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      '@typescript-eslint/no-non-null-assertion': 'off', // `noUncheckedIndexedAccess` makes `list[i]!` the way to say "this index exists"
      '@typescript-eslint/no-confusing-void-expression': 'off', // style only
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/restrict-plus-operands': ['error', { allowNumberAndString: true }],
      complexity: ['error', 30]
    }
  },
  // apps/web does not use `noUncheckedIndexedAccess` (the frozen home page has 300 places without it).
  // There, this rule calls a needed "is it there?" check useless.
  { files: ['apps/web/src/**/*.ts'], rules: { '@typescript-eslint/no-unnecessary-condition': 'off' } },
  // The home page is frozen (owner, 2026-12-23). Its unsafe-type rules stay on; rules that ask for a rewrite are off.
  {
    files: ['apps/web/src/lib/landing/**/*.ts'],
    rules: { complexity: 'off', '@typescript-eslint/no-unnecessary-type-assertion': 'off', '@typescript-eslint/no-unsafe-class-instance-assignment': 'off' }
  },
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
