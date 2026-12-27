/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

// `base` is relative, so the same build works on GitHub Pages, on localhost and from a subfolder.
export default defineConfig({
  base: './',
  build: {
    target: 'es2023',
    chunkSizeWarningLimit: 1500,
    rollupOptions: { input: { main: 'index.html' } },
  },
  server: { port: 4340, strictPort: true, host: '127.0.0.1' },
  preview: { port: 4341, strictPort: true, host: '127.0.0.1' },
  // Many tests fly whole flights. A slow machine takes longer, but must not fail for that.
  test: { testTimeout: 120_000 },
});
