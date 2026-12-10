import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { alphaTab } from '@coderline/alphatab-vite';

export default defineConfig({
  plugins: [react(), alphaTab()],
  build: {
    chunkSizeWarningLimit: 1500,
  },
  server: {
    host: '::',
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './tst/setupTests.ts',
    include: ['src/**/*.{test,spec}.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'html'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.test.{ts,tsx}',
        'src/**/__tests__/**',
        'src/index.tsx',
        'src/vite-env.d.ts',
      ],
    },
  },
});
