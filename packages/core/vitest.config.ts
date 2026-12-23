import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/index.ts'],
      // PLAN 12.2 criterion 5: coverage of packages/core is 90 percent or more.
      reporter: ['text-summary', 'json'],
      thresholds: { lines: 90, statements: 90, functions: 90, branches: 90 }
    }
  }
});
