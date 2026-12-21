import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    globalSetup: ['./tests/setup/global.ts'],
    // Integration tests share one database file; running them in parallel
    // would interleave writes and make failures meaningless.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 180_000,
    env: {
      DATABASE_URL: 'file:./prisma/test.db',
      DATABASE_PROVIDER: 'sqlite',
      AUTH_SECRET: 'test-secret-not-used-for-anything-real',
      NODE_ENV: 'test',
    },
  },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
});
