import {
  clearProgress,
  emptySave,
  mergeSaves,
  type SaveData,
} from '../../server/saveSchema';
import { ApiError, api, isUnreachable, type ClientSession } from './api';
import { isStandalone } from './platform';
import { readLocalSave, writeLocalSave } from './storage';

export type SyncStatus = 'synced' | 'saving' | 'offline';

export interface SyncSnapshot {
  save: SaveData;
  status: SyncStatus;
  /** Goes up whenever another device's Zen board replaces the one that was open here. */
  zenRevision: number;
}

interface Options {
  profileId: string;
  /** Save that came with the session, or `null` when the server could not be reached. */
  remote: SaveData | null;
  /** Called with every fresh session, e.g. after a device was unlinked or a cat was renamed. */
  onSession: (session: ClientSession) => void;
}

const PUSH_DELAY = 400;
const RETRY_MIN = 2000;
const RETRY_MAX = 30_000;
/** `visibilitychange` and `focus` usually arrive together; one refresh is enough. */
const REFRESH_GAP = 1000;

/** Equal timestamps mean the same Zen board, whatever the order of its keys. */
const fingerprint = (save: SaveData): string => JSON.stringify({ ...save, zen: null });

/**
 * Keeps one profile's save in memory, in localStorage and on the server. Changes apply at once;
 * uploads are debounced and retried until they arrive, so a Wi-Fi hiccup never costs progress.
 * Returning to the app fetches the server copy again, to continue where another device stopped.
 */
export class SaveSync {
  readonly profileId: string;
  private readonly onSession: Options['onSession'];
  private snapshot: SyncSnapshot;
  private readonly listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private retryDelay = RETRY_MIN;
  private lastPull = 0;
  private dirty = false;
  private wantPull = false;
  private busy = false;
  private stopped = false;

  constructor({ profileId, remote, onSession }: Options) {
    this.profileId = profileId;
    this.onSession = onSession;
    this.snapshot = {
      save: readLocalSave(profileId) ?? emptySave(),
      status: 'offline',
      zenRevision: 0,
    };
    if (remote) {
      this.lastPull = Date.now();
      this.adopt(remote);
    }
  }

  start(): void {
    this.stopped = false;
    window.addEventListener('online', this.refresh);
    window.addEventListener('focus', this.refresh);
    window.addEventListener('pagehide', this.flush);
    document.addEventListener('visibilitychange', this.onVisibility);
    if (this.snapshot.status === 'offline') {
      this.wantPull = true;
      // The mobile apps open at once with what they have, before they ask the home server.
      this.schedule(isStandalone() ? 0 : this.retryDelay);
    } else if (this.dirty) this.schedule(PUSH_DELAY);
  }

  stop(): void {
    this.flush();
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    window.removeEventListener('online', this.refresh);
    window.removeEventListener('focus', this.refresh);
    window.removeEventListener('pagehide', this.flush);
    document.removeEventListener('visibilitychange', this.onVisibility);
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getSnapshot = (): SyncSnapshot => this.snapshot;

  readonly update = (change: (save: SaveData) => SaveData): void => {
    const save = change(this.snapshot.save);
    if (save === this.snapshot.save) return;
    this.dirty = true;
    writeLocalSave(this.profileId, save);
    this.set({ save, status: this.snapshot.status === 'offline' ? 'offline' : 'saving' });
    if (this.snapshot.status !== 'offline' || !this.timer) this.schedule(PUSH_DELAY);
  };

  /**
   * Starts over on every device. The website needs the server for that, so it rejects while that is
   * unreachable. The mobile apps reset themselves and pass the new epoch on with the next upload.
   */
  async reset(): Promise<void> {
    try {
      this.adopt(await api.resetProgress(this.profileId));
    } catch (error) {
      if (!isStandalone() || !isUnreachable(error)) throw error;
      this.update(clearProgress);
    }
  }

  /** Fetches the session again, e.g. from a home server that was just connected. */
  reload(): void {
    this.wantPull = true;
    this.schedule(0);
  }

  private set(patch: Partial<SyncSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    this.listeners.forEach((l) => l());
  }

  /** Merges the server's copy with this one and notes whether the server still lacks something. */
  private adopt(remote: SaveData): void {
    const local = this.snapshot.save;
    const save = mergeSaves(remote, local);
    this.dirty = fingerprint(save) !== fingerprint(remote);
    this.retryDelay = RETRY_MIN;
    writeLocalSave(this.profileId, save);
    this.set({
      save,
      status: this.dirty ? 'saving' : 'synced',
      zenRevision: this.snapshot.zenRevision + (save.zenUpdatedAt === local.zenUpdatedAt ? 0 : 1),
    });
  }

  private schedule(delay: number): void {
    if (this.stopped) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      if (this.busy) this.schedule(PUSH_DELAY);
      else void (this.dirty && !this.wantPull ? this.push() : this.pull());
    }, delay);
  }

  private readonly refresh = (): void => {
    if (document.visibilityState === 'hidden') return;
    if (this.snapshot.status !== 'offline' && Date.now() - this.lastPull < REFRESH_GAP) return;
    this.lastPull = Date.now();
    this.wantPull = true;
    this.schedule(0);
  };

  private readonly onVisibility = (): void => {
    if (document.visibilityState === 'hidden') this.flush();
    else this.refresh();
  };

  /** Last-chance upload while the page is going away. */
  private readonly flush = (): void => {
    if (!this.dirty || this.stopped) return;
    // Browsers cap keepalive bodies at 64 KB; localStorage covers anything bigger.
    if (JSON.stringify(this.snapshot.save).length > 60_000) return;
    api.putSave(this.profileId, this.snapshot.save, true).catch(() => undefined);
  };

  private async pull(): Promise<void> {
    if (this.stopped) return;
    this.busy = true;
    this.wantPull = false;
    try {
      const session = await api.session();
      if (this.stopped) return;
      if (session.profile && session.profile.id === this.profileId) {
        this.adopt(session.save);
        if (this.dirty) this.schedule(PUSH_DELAY);
      } else if (!session.profile && !session.profiles.some((p) => p.id === this.profileId)) {
        this.forget();
      }
      this.onSession(session);
    } catch {
      this.fail(true);
    } finally {
      this.busy = false;
    }
  }

  private async push(): Promise<void> {
    if (this.stopped) return;
    this.busy = true;
    this.dirty = false;
    try {
      // Another device may have contributed; anything changed meanwhile here still wins.
      const remote = await api.putSave(this.profileId, this.snapshot.save);
      if (this.stopped) return;
      this.adopt(remote);
      if (this.dirty) this.schedule(PUSH_DELAY);
    } catch (error) {
      if (this.stopped) return;
      this.dirty = true;
      // Deleted by the household admin: the next session tells who can play here now.
      const gone = error instanceof ApiError && error.status === 404;
      if (gone) {
        this.wantPull = true;
        this.schedule(0);
      } else this.fail(false);
    } finally {
      this.busy = false;
    }
  }

  /** The profile was deleted, so its local copy must not come back with the next upload. */
  private forget(): void {
    writeLocalSave(this.profileId, null);
    this.dirty = false;
  }

  private fail(pull: boolean): void {
    if (this.stopped) return;
    this.wantPull = pull;
    this.set({ status: 'offline' });
    this.schedule(this.retryDelay);
    this.retryDelay = Math.min(RETRY_MAX, this.retryDelay * 2);
  }
}
