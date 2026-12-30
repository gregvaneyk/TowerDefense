import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    // Gameplay UI/renderer are lazy chunks (~121 kB + ~243 kB). The remaining entry chunk
    // contains React + title/campaign screens and is ~509 kB raw / ~151 kB gzip, so the
    // default 500 kB advisory threshold is raised slightly; our perf probe tracks the real
    // byte counts (`docs/evidence/perf-after-split.json`).
    chunkSizeWarningLimit: 600,
  },
  server: { host: '127.0.0.1', port: 4173 },
  preview: { host: '127.0.0.1', port: 4173 },
  test: {
    include: ['src/**/*.test.ts', 'tests/**/*.test.ts'],
    environment: 'node',
  },
});
