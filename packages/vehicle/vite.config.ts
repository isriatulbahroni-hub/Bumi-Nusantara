import { defineConfig } from 'vite';

// Harness mandiri modul kendaraan: `npm run dev -w @bumi/vehicle` lalu buka /dev.html.
export default defineConfig({ server: { open: '/dev.html' } });
