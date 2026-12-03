import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    globalSetup: ['tests/global-setup.ts'],
    testTimeout: 30000,
    hookTimeout: 120000,
    fileParallelism: false,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://atendefacil:atendefacil@localhost:54329/atendefacil_test',
      JWT_ACCESS_SECRET: 'test-access-secret-with-at-least-32-chars!!',
      ENCRYPTION_KEY: 'MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=',
      META_APP_SECRET: 'segredo-do-app-de-teste',
      META_WEBHOOK_VERIFY_TOKEN: 'token-de-verificacao-de-teste',
      JWT_REFRESH_SECRET: 'test-refresh-secret-with-at-least-32-chars!',
    },
  },
});
