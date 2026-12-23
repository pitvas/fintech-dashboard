import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['wasm/tests/**/*.spec.ts'],
  },
});
