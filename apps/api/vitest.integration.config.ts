import { defineConfig } from 'vitest/config';
import swc from 'unplugin-swc';

export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['test/integration/**/*.int-spec.ts'],
    exclude: ['node_modules', 'dist'],
    testTimeout: 30000,
  },
  plugins: [swc.vite({ module: { type: 'es6' } })],
});
