import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

const llmProxyTarget =
  process.env.VITE_LLM_PROXY_TARGET ?? 'http://llm-proxy.home.ts:8100';

export default defineConfig({
  plugins: [react()],
  server: {
    host: '::',
    proxy: {
      '/llm-proxy': {
        target: llmProxyTarget,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/llm-proxy/, ''),
      },
    },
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
