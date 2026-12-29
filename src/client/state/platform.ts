/** Put on `window` by the native shell before the page loads, so the web build needs no import. */
interface CapacitorGlobal {
  Capacitor?: { isNativePlatform?: () => boolean };
}

/**
 * True inside the Android and iOS apps, which keep everything on the device and use a home server
 * only when one is configured. The website served by Docker always talks to its own server.
 */
export const isStandalone = (): boolean =>
  import.meta.env.VITE_STANDALONE === 'true' ||
  (globalThis as CapacitorGlobal).Capacitor?.isNativePlatform?.() === true;
