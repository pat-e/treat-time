export type ScreenName = 'home' | 'map' | 'level' | 'endless';

/** Entries of the browser history below each screen. Home is the page as it was opened. */
const DEPTH: Record<ScreenName, number> = { home: 0, map: 1, endless: 1, level: 2 };

export interface ScreenHistoryListener {
  /** Back was used on the map, which leads home. */
  onHome: () => void;
  /** Back was used during a puzzle, where it is almost always a swipe that went over the edge. */
  onIgnored: () => void;
}

/**
 * Gives Android's Back gesture something to go back to, because it closes the app otherwise.
 *
 * The screen on display decides how many entries the history has. Whenever Back moves the browser
 * away from there during a puzzle, it is sent forward again. The entry is not pushed a second time
 * on purpose: Chrome lets Back skip entries that were added without a tap, so a second accidental
 * swipe would still close the app.
 */
export class ScreenHistory {
  private screen: ScreenName = 'home';
  private listener: ScreenHistoryListener | null = null;
  /** The browser moves through its history asynchronously and reports the arrival by `popstate`. */
  private moving = false;

  /** Runs once for the whole page. Returns the cleanup. */
  start(): () => void {
    // A reload keeps the entry of the screen that was open, but the app starts at home again.
    if (this.depth() >= history.length || !this.tag()) this.write('home', true);
    window.addEventListener('popstate', this.onPopState);
    this.settle();
    return () => window.removeEventListener('popstate', this.onPopState);
  }

  /** Connects the player who is playing. The cleanup leaves no entries behind. */
  listen(listener: ScreenHistoryListener): () => void {
    this.listener = listener;
    return () => {
      this.listener = null;
      this.show('home');
    };
  }

  /** Has to be called with every screen that opens, however the player got there. */
  show(screen: ScreenName): void {
    this.screen = screen;
    this.settle();
  }

  private tag(): ScreenName | undefined {
    return (history.state as { treatTimeScreen?: ScreenName } | null)?.treatTimeScreen;
  }

  private depth(): number {
    return DEPTH[this.tag() ?? 'home'] ?? 0;
  }

  private write(screen: ScreenName, replace = false): void {
    const state = { treatTimeScreen: screen };
    if (replace) history.replaceState(state, '');
    else history.pushState(state, '');
  }

  private move(delta: number): void {
    if (delta === 0) return;
    this.moving = true;
    history.go(delta);
  }

  /** Brings the history in line with the screen, once the browser has arrived somewhere. */
  private settle(): void {
    if (this.moving) return;
    const missing = DEPTH[this.screen] - this.depth();
    if (missing < 0) this.move(missing);
    if (missing > 1) this.write('map');
    if (missing > 0) this.write(this.screen);
    // The map and an endless game share the same depth.
    if (missing === 0 && this.tag() !== this.screen) this.write(this.screen, true);
  }

  private readonly onPopState = (): void => {
    if (this.moving) {
      this.moving = false;
      this.settle();
      return;
    }
    const missing = DEPTH[this.screen] - this.depth();
    if (missing > 0 && this.screen === 'map') {
      this.screen = 'home';
      this.listener?.onHome();
      return;
    }
    if (missing > 0) this.listener?.onIgnored();
    // Also undoes the Forward button of desktop browsers, whose screen is gone.
    this.move(missing);
  };
}
