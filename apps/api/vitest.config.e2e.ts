import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    globalSetup: ['./test/global-setup.ts'],
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 60_000,
    env: {
      NODE_ENV: 'test',
      LOG_LEVEL: 'warn',
      DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgres://otto:otto@localhost:5432/otto_test',
      JWT_SECRET: 'test-secret-jwt',
      LINK_SECRET: 'test-secret-links',
      TOOLS_API_KEY: 'test-tools-key',
      STORAGE_DIR: './var/test-files',
      DEMO_ENABLED: 'true',
      RATE_LIMIT_PER_MINUTE: '100000',
    },
  },
});
