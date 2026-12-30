import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ScreenHistory, type ScreenName } from '../client/state/screenHistory';

/** Session history of a tab. Like in a browser, moving through it takes a moment. */
class FakeHistory {
  entries: unknown[] = [null];
  index = 0;
  /** Back was used on the first entry, which closes an installed web app. */
  closed = false;
  private queue: number[] = [];

  get length(): number {
    return this.entries.length;
  }
  get state(): unknown {
    return this.entries[this.index];
  }
  pushState(state: unknown): void {
    this.entries.splice(++this.index, Infinity, state);
  }
  replaceState(state: unknown): void {
    this.entries[this.index] = state;
  }
  go(delta: number): void {
    this.queue.push(delta);
  }
  back(): void {
    if (this.index === 0 && this.queue.length === 0) this.closed = true;
    else this.go(-1);
  }
  /** Lets the browser finish everything that was asked for. */
  arrive(): void {
    for (let i = 0; this.queue.length > 0; i++) {
      if (i > 20) throw new Error('The history never comes to rest');
      const target = this.index + this.queue.shift()!;
      if (target < 0 || target >= this.length) continue;
      this.index = target;
      window.dispatchEvent(new Event('popstate'));
    }
  }
  tags(): (string | undefined)[] {
    return this.entries
      .slice(0, this.index + 1)
      .map((s) => (s as { treatTimeScreen?: string } | null)?.treatTimeScreen);
  }
}

let browser: FakeHistory;
let screens: ScreenHistory;
let screen: ScreenName;
let toasts: number;
let leave: () => void;

/** Same wiring as in Player: every change of the screen is reported. */
const open = (next: ScreenName): void => {
  screen = next;
  screens.show(next);
};
const listen = (): (() => void) =>
  screens.listen({ onHome: () => open('home'), onIgnored: () => void toasts++ });
const swipeBack = (): void => {
  browser.back();
  browser.arrive();
};

beforeEach(() => {
  browser = new FakeHistory();
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('history', browser);
  screens = new ScreenHistory();
  toasts = 0;
  // React's strict mode runs every effect twice.
  screens.start()();
  screens.start();
  listen()();
  leave = listen();
  open('home');
});
afterEach(() => vi.unstubAllGlobals());

describe('Back during a puzzle', () => {
  it.each([
    ['level', ['home', 'map', 'level']],
    ['endless', ['home', 'endless']],
  ] as const)('keeps the %s open, however often it is used', (name, tags) => {
    if (name === 'level') open('map');
    open(name);
    for (let i = 1; i <= 5; i++) {
      swipeBack();
      expect(screen).toBe(name);
      expect(toasts).toBe(i);
      expect(browser.tags()).toEqual(tags);
    }
    expect(browser.closed).toBe(false);
    expect(browser.length).toBe(tags.length);
  });

  it('survives two swipes in quick succession', () => {
    open('map');
    open('level');
    browser.back();
    browser.back();
    browser.arrive();
    expect(screen).toBe('level');
    expect(browser.tags()).toEqual(['home', 'map', 'level']);
    expect(browser.closed).toBe(false);
  });
});

describe('Back outside a puzzle', () => {
  it('leads from the map to home, and closes the app from there', () => {
    open('map');
    swipeBack();
    expect(screen).toBe('home');
    expect(toasts).toBe(0);
    expect(browser.closed).toBe(false);
    swipeBack();
    expect(browser.closed).toBe(true);
  });
});

describe('the buttons of the game', () => {
  it('leave without a toast and without entries that Back would stop at', () => {
    open('map');
    open('level');
    swipeBack();
    toasts = 0;
    open('map');
    browser.arrive();
    expect(browser.tags()).toEqual(['home', 'map']);
    open('home');
    browser.arrive();
    open('endless');
    open('home');
    browser.arrive();
    expect(browser.tags()).toEqual(['home']);
    expect(screen).toBe('home');
    expect(toasts).toBe(0);
    swipeBack();
    expect(browser.closed).toBe(true);
  });

  it('add no entries from level to level', () => {
    open('map');
    for (let i = 0; i < 4; i++) open('level');
    expect(browser.tags()).toEqual(['home', 'map', 'level']);
  });

  it('may be faster than the browser', () => {
    open('map');
    open('level');
    open('map');
    open('level');
    browser.arrive();
    expect(browser.tags()).toEqual(['home', 'map', 'level']);
    open('map');
    open('home');
    open('endless');
    browser.arrive();
    expect(browser.tags()).toEqual(['home', 'endless']);
    expect(toasts).toBe(0);
  });
});

it('ignores the Forward button', () => {
  open('map');
  open('home');
  browser.arrive();
  browser.go(1);
  browser.arrive();
  expect(screen).toBe('home');
  expect(browser.tags()).toEqual(['home']);
  expect(toasts).toBe(0);
});

it('cleans up when the player changes during a puzzle', () => {
  open('map');
  open('level');
  leave();
  listen();
  open('home');
  browser.arrive();
  expect(browser.tags()).toEqual(['home']);
});

it('starts at the first entry again after a reload', () => {
  open('map');
  open('level');
  vi.stubGlobal('window', new EventTarget());
  screens = new ScreenHistory();
  screens.start()();
  screens.start();
  browser.arrive();
  expect(browser.tags()).toEqual(['home']);
});
