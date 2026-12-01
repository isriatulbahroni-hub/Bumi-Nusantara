import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

/** Harness mandiri: `npx vite packages/world --config packages/world/vite.config.ts` lalu buka /dev.html. */
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  resolve: {
    alias: { '@bumi/core': fileURLToPath(new URL('../core/src/index.ts', import.meta.url)) },
  },
  build: {
    outDir: fileURLToPath(new URL('../../node_modules/.cache/world-dev', import.meta.url)),
    emptyOutDir: true,
    rollupOptions: { input: fileURLToPath(new URL('./dev.html', import.meta.url)) },
  },
});
