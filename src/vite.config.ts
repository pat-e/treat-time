import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vitest/config';

const clientDir = path.resolve(import.meta.dirname, 'dist/client');

export default defineConfig({
  plugins: [
    react(),
    {
      // Gives every build its own service worker cache, so old assets get cleaned up.
      name: 'stamp-service-worker',
      apply: 'build',
      closeBundle() {
        const file = path.join(clientDir, 'sw.js');
        if (!fs.existsSync(file)) return;
        const source = fs.readFileSync(file, 'utf8');
        fs.writeFileSync(file, source.replace('__BUILD_ID__', Date.now().toString(36)));
      },
    },
  ],
  build: {
    outDir: clientDir,
    emptyOutDir: true,
    target: 'es2020',
    rollupOptions: { input: ['index.html', 'admin.html'] },
  },
  server: { host: true, proxy: { '/api': 'http://127.0.0.1:8080' } },
  test: { include: ['tests/**/*.test.ts'], environment: 'node' },
});
