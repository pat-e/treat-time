import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsModal } from '../client/screens/SettingsModal';
import { applyEdgeMargin, edgeMarginEnabled, setEdgeMargin } from '../client/state/edgeMargin';

const ANDROID =
  'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1';
const DESKTOP =
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';

let storage: Map<string, string>;
let classes: Set<string>;
const use = (userAgent: string): void => void vi.stubGlobal('navigator', { userAgent });

beforeEach(() => {
  storage = new Map();
  classes = new Set();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => void storage.set(k, v),
  });
  const toggle = (name: string, on: boolean): void =>
    void (on ? classes.add(name) : classes.delete(name));
  vi.stubGlobal('document', { documentElement: { classList: { toggle } } });
});
afterEach(() => vi.unstubAllGlobals());

const settingsSwitch = (): string | undefined => {
  const html = renderToStaticMarkup(
    createElement(SettingsModal, {
      profile: { id: 'p', name: 'Ada', catName: 'Mochi', coat: 'tuxedo' } as never,
      muted: false,
      status: 'saved' as never,
      onToggleMute: () => {},
      onProfile: () => {},
      onSwitch: async () => {},
      onReset: async () => {},
      onServerChange: () => {},
      onClose: () => {},
    }),
  );
  return /aria-checked="(true|false)"[^>]*>Edge-swipe safety margin/.exec(html)?.[1];
};

describe('edge-swipe safety margin', () => {
  it.each([
    ['Android', ANDROID, true],
    ['iPhone', IPHONE, false],
    ['desktop', DESKTOP, false],
  ])('has the right default on %s', (_, userAgent, on) => {
    use(userAgent);
    expect(edgeMarginEnabled()).toBe(on);
    applyEdgeMargin();
    expect(classes.has('edge-margin')).toBe(on);
    expect(settingsSwitch()).toBe(String(on));
    expect(storage.size).toBe(0);
  });

  it.each([
    ['off on Android', ANDROID, false],
    ['on on iPhone', IPHONE, true],
  ])('can be turned %s and stays that way', (_, userAgent, on) => {
    use(userAgent);
    applyEdgeMargin();
    setEdgeMargin(on);
    expect(classes.has('edge-margin')).toBe(on);
    classes.clear();
    applyEdgeMargin();
    expect(classes.has('edge-margin')).toBe(on);
    expect(settingsSwitch()).toBe(String(on));
  });
});
