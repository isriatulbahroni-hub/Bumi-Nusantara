import { defineConfig } from 'vite';

/** Harness mandiri: `npm run dev -w @bumi/world`, lalu buka http://localhost:5174/dev.html */
export default defineConfig({
  server: { port: 5174 },
  worker: { format: 'es' },
});
