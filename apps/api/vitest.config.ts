import { defineConfig } from 'vitest/config';
import swc from 'unplugin-swc';

export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['src/**/*.spec.ts'],
    exclude: ['node_modules', 'dist'],
    env: {
      NODE_ENV: 'dev',
      DATABASE_URL: 'postgresql://test:test@localhost:5432/test',
      REDIS_URL: 'redis://localhost:6379',
      JWT_ACCESS_SECRET: 'test-secret-12345678',
      JWT_REFRESH_SECRET: 'test-refresh-12345678',
    },
  },
  plugins: [swc.vite({ module: { type: 'es6' } })],
});
