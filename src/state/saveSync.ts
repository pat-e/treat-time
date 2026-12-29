import { emptySave, mergeSaves, type SaveData } from '../../server/saveSchema';
import { ApiError, api } from './api';
import { readLocalSave, writeLocalSave } from './storage';

export type SyncStatus = 'synced' | 'saving' | 'offline';

export interface SyncSnapshot {
  save: SaveData;
  status: SyncStatus;
  /** False until the first answer (or failure) from the server. */
  ready: boolean;
}

const PUSH_DELAY = 400;
const RETRY_MIN = 2000;
const RETRY_MAX = 30_000;

/**
 * Keeps one profile's save in memory, in localStorage and on the server. Changes apply at once;
 * uploads are debounced and retried until they arrive, so a Wi-Fi hiccup never costs progress.
 */
export class SaveSync {
  private snapshot: SyncSnapshot;
  private readonly listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private retryDelay = RETRY_MIN;
  private dirty = false;
  private busy = false;
  private stopped = false;

  constructor(
    readonly profileId: string,
    private readonly onProfileGone: () => void,
  ) {
    this.snapshot = {
      save: readLocalSave(profileId) ?? emptySave(),
      status: 'saving',
      ready: false,
    };
  }

  start(): void {
    this.stopped = false;
    window.addEventListener('online', this.retryNow);
    window.addEventListener('pagehide', this.flush);
    document.addEventListener('visibilitychange', this.onVisibility);
    void this.pull();
  }

  stop(): void {
    this.flush();
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    window.removeEventListener('online', this.retryNow);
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

  private set(patch: Partial<SyncSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch };
    this.listeners.forEach((l) => l());
  }

  private schedule(delay: number): void {
    if (this.stopped) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void (this.snapshot.ready && this.dirty ? this.push() : this.pull());
    }, delay);
  }

  private readonly retryNow = (): void => {
    if (this.snapshot.status !== 'synced') this.schedule(0);
  };

  private readonly onVisibility = (): void => {
    if (document.visibilityState === 'hidden') this.flush();
    else this.retryNow();
  };

  /** Last-chance upload while the page is going away. */
  private readonly flush = (): void => {
    if (!this.dirty || this.stopped) return;
    // Browsers cap keepalive bodies at 64 KB; localStorage covers anything bigger.
    if (JSON.stringify(this.snapshot.save).length > 60_000) return;
    api.putSave(this.profileId, this.snapshot.save, true).catch(() => undefined);
  };

  private async pull(): Promise<void> {
    if (this.busy || this.stopped) return;
    this.busy = true;
    try {
      const remote = await api.getSave(this.profileId);
      if (this.stopped) return;
      const save = mergeSaves(remote, this.snapshot.save);
      this.dirty = JSON.stringify(save) !== JSON.stringify(remote);
      this.retryDelay = RETRY_MIN;
      writeLocalSave(this.profileId, save);
      this.set({ save, ready: true, status: this.dirty ? 'saving' : 'synced' });
      if (this.dirty) this.schedule(PUSH_DELAY);
    } catch (error) {
      this.fail(error);
    } finally {
      this.busy = false;
    }
  }

  private async push(): Promise<void> {
    if (this.stopped) return;
    if (this.busy) return this.schedule(PUSH_DELAY);
    this.busy = true;
    this.dirty = false;
    try {
      const remote = await api.putSave(this.profileId, this.snapshot.save);
      if (this.stopped) return;
      this.retryDelay = RETRY_MIN;
      // Another device may have contributed; anything changed meanwhile here still wins.
      const save = mergeSaves(remote, this.snapshot.save);
      writeLocalSave(this.profileId, save);
      this.set({ save, status: this.dirty ? 'saving' : 'synced' });
    } catch (error) {
      this.dirty = true;
      this.fail(error);
    } finally {
      this.busy = false;
    }
  }

  private fail(error: unknown): void {
    if (this.stopped) return;
    if (error instanceof ApiError && error.status === 404) {
      writeLocalSave(this.profileId, null);
      this.dirty = false;
      this.onProfileGone();
      return;
    }
    this.set({ status: 'offline', ready: true });
    this.schedule(this.retryDelay);
    this.retryDelay = Math.min(RETRY_MAX, this.retryDelay * 2);
  }
}
