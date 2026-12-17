import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./packages/web/src', import.meta.url)),
    },
  },
  esbuild: {
    jsx: 'automatic',
  },
  test: {
    testTimeout: 30000,
    minWorkers: 1,
    maxWorkers: 4,
    include: ['packages/*/src/**/*.{test.ts,test.tsx}', 'scripts/*.test.ts'],
    exclude: ['**/node_modules/**', '**/dist/**', '**/targets/**', '**/.worktrees/**'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      reportsDirectory: './coverage',
      include: [
        'packages/*/src/**/*.{ts,tsx}',
        'scripts/export-static-snapshot.ts',
        'scripts/continuous-shift.ts',
      ],
      exclude: ['**/*.test.{ts,tsx}', '**/dist/**', '**/.next/**'],
    },
  },
});
