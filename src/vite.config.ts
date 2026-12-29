import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vitest/config';

const clientDir = path.resolve(import.meta.dirname, 'dist/client');

/** `--mode standalone` (or VITE_STANDALONE=true) builds the offline client of the mobile apps. */
export default defineConfig(({ mode }) => {
  if (mode === 'standalone') process.env.VITE_STANDALONE = 'true';
  const standalone = process.env.VITE_STANDALONE === 'true';
  return {
    // The native web view has no fixed root, so all paths have to be relative there.
    base: standalone ? './' : '/',
    plugins: [
      react(),
      {
        // Gives every build its own service worker cache, so old assets get cleaned up.
        name: 'stamp-service-worker',
        apply: 'build',
        closeBundle() {
          const file = path.join(clientDir, 'sw.js');
          if (!fs.existsSync(file)) return;
          if (standalone) return fs.rmSync(file);
          const source = fs.readFileSync(file, 'utf8');
          fs.writeFileSync(file, source.replace('__BUILD_ID__', Date.now().toString(36)));
        },
      },
    ],
    build: {
      outDir: clientDir,
      emptyOutDir: true,
      target: 'es2020',
      // The admin panel belongs to the server and is not part of the apps.
      rollupOptions: { input: standalone ? ['index.html'] : ['index.html', 'admin.html'] },
    },
    server: { host: true, proxy: { '/api': 'http://127.0.0.1:8080' } },
    test: { include: ['tests/**/*.test.ts'], environment: 'node' },
  };
});
