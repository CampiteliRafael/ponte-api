import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    swc.vite({
      tsconfigFile: './apps/api/tsconfig.json',
      module: {
        type: 'es6',
      },
    }),
  ],
  test: {
    include: ['apps/*/src/**/*.spec.ts', 'apps/*/src/**/*.test.ts'],
    exclude: ['apps/api/src/auth/authentication-http.integration.spec.ts'],
    environment: 'node',
    clearMocks: true,
    restoreMocks: true,
    fileParallelism: false,
  },
});
