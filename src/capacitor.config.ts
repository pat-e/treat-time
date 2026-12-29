import type { CapacitorConfig } from '@capacitor/cli';

/** Native shell of the Android and iOS apps. See docs/mobile-apps.md. */
const config: CapacitorConfig = {
  appId: 'io.github.pate.treattime',
  appName: 'Treat Time',
  webDir: 'dist/client',
  backgroundColor: '#fff6e3',
  // The page is served from https://localhost, while a home server may only speak plain http.
  android: { allowMixedContent: true },
  server: { androidScheme: 'https' },
};

export default config;
