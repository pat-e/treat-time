import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  emptySave,
  mergeSaves,
  type ProfileSummary,
  type SaveData,
  type Session,
} from '../server/saveSchema';
import { createEndlessGame } from '../client/engine/game';
import { chooseTurn } from '../client/engine/bot';
import { recordEndlessTurn } from '../client/screens/EndlessScreen';
import { SaveSync } from '../client/state/saveSync';

/** A tiny stand-in for the browser and the server. */
let server: { save: SaveData | null; linked: boolean; online: boolean; puts: number };
let storage: Map<string, string>;
let sessions: Session[];

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status });

beforeEach(() => {
  vi.useFakeTimers();
  server = { save: emptySave(), linked: true, online: true, puts: 0 };
  storage = new Map();
  sessions = [];
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }));
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => void storage.set(k, v),
    removeItem: (k: string) => void storage.delete(k),
  });
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    if (!server.online) throw new TypeError('network down');
    if (url === '/api/session') return json(200, session());
    if (!server.save) return json(404, { error: 'Profile not found' });
    if (init.method === 'PUT') {
      server.puts++;
      server.save = mergeSaves(server.save, JSON.parse(String(init.body)));
    }
    if (url.endsWith('/reset')) resetServer();
    return json(200, server.save);
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const profile = { id: 'p1', name: 'Pat', catName: 'Mochi', coat: 'tuxedo' } as ProfileSummary;
const session = (): Session =>
  server.save && server.linked
    ? { profile, save: server.save, deviceToken: 'token' }
    : { profile: null, profiles: server.save ? [profile] : [] };
const resetServer = (): void => {
  server.save = { ...emptySave(), resetEpoch: server.save!.resetEpoch + 1 };
};

/** Opens the app: the session is loaded first, or not at all without a connection. */
const start = async (): Promise<SaveSync> => {
  const remote = server.online ? server.save : null;
  const onSession = (s: Session): void => void sessions.push(s);
  const sync = new SaveSync({ profileId: 'p1', remote, onSession });
  sync.start();
  await vi.advanceTimersByTimeAsync(0);
  return sync;
};
/** Leaves the app for a while and comes back to it. */
const comeBack = async (): Promise<void> => {
  const visibility = (visibilityState: string): void => {
    Object.assign(document, { visibilityState });
    document.dispatchEvent(new Event('visibilitychange'));
  };
  visibility('hidden');
  await vi.advanceTimersByTimeAsync(5000);
  visibility('visible');
  window.dispatchEvent(new Event('focus'));
  await vi.advanceTimersByTimeAsync(0);
};

const win = (level: number) => (s: SaveData): SaveData => ({
  ...s,
  progress: {
    highestLevel: Math.max(s.progress.highestLevel, level + 1),
    levels: { ...s.progress.levels, [level]: { stars: 2, score: 500 } },
  },
});

describe('SaveSync', () => {
  it('uploads changes once, after a short pause', async () => {
    const sync = await start();
    expect(sync.getSnapshot()).toMatchObject({ status: 'synced' });
    sync.update(win(1));
    sync.update(win(2));
    expect(sync.getSnapshot().save.progress.highestLevel).toBe(3);
    await vi.advanceTimersByTimeAsync(1000);
    expect(server.puts).toBe(1);
    expect(server.save!.progress.highestLevel).toBe(3);
    expect(sync.getSnapshot().status).toBe('synced');
  });

  it('keeps playing offline and catches up on its own', async () => {
    const sync = await start();
    server.online = false;
    sync.update(win(1));
    await vi.advanceTimersByTimeAsync(1000);
    expect(sync.getSnapshot().status).toBe('offline');
    sync.update(win(2));
    server.online = true;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(sync.getSnapshot().status).toBe('synced');
    expect(server.save!.progress.highestLevel).toBe(3);
  });

  it('restores unsent progress from this device after a restart', async () => {
    server.online = false;
    const first = await start();
    first.update(win(1));
    first.stop();
    server.online = true;
    const second = await start();
    expect(second.getSnapshot().save.progress.highestLevel).toBe(2);
    await vi.advanceTimersByTimeAsync(1000);
    expect(server.save!.progress.highestLevel).toBe(2);
  });

  it('picks up progress made on another device', async () => {
    server.save = win(7)(emptySave());
    const sync = await start();
    expect(sync.getSnapshot().save.progress.highestLevel).toBe(8);
    expect(server.puts).toBe(0);
  });

  it.each(['visibilitychange', 'focus'])('refreshes on %s', async (event) => {
    const sync = await start();
    await vi.advanceTimersByTimeAsync(5000);
    server.save = win(7)(emptySave());
    (event === 'focus' ? window : document).dispatchEvent(new Event(event));
    await vi.advanceTimersByTimeAsync(0);
    expect(sync.getSnapshot()).toMatchObject({ status: 'synced' });
    expect(sync.getSnapshot().save.progress.highestLevel).toBe(8);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(server.puts).toBe(0);
  });

  it('merges both ways when coming back with unsent progress', async () => {
    const sync = await start();
    server.online = false;
    sync.update(win(1));
    await vi.advanceTimersByTimeAsync(1000);
    server.online = true;
    server.save = win(2)(emptySave());
    await comeBack();
    await vi.advanceTimersByTimeAsync(1000);
    expect(Object.keys(sync.getSnapshot().save.progress.levels)).toEqual(['1', '2']);
    expect(server.save).toEqual(sync.getSnapshot().save);
  });

  it('announces a Zen board that was continued elsewhere, but not its own', async () => {
    const sync = await start();
    const first = chooseTurn(createEndlessGame('zen', 3))!;
    sync.update((s) => recordEndlessTurn(s, first));
    await vi.advanceTimersByTimeAsync(1000);
    await comeBack();
    expect(sync.getSnapshot().zenRevision).toBe(0);
    vi.advanceTimersByTime(1000);
    const elsewhere = recordEndlessTurn(server.save!, chooseTurn(first.state)!);
    server.save = elsewhere;
    await comeBack();
    expect(sync.getSnapshot().zenRevision).toBe(1);
    expect(sync.getSnapshot().save.zen).toEqual(JSON.parse(JSON.stringify(elsewhere.zen)));
  });

  it('forgets the local copy when the profile was deleted', async () => {
    const sync = await start();
    sync.update(win(1));
    expect(storage.has('treat-time:save:p1')).toBe(true);
    server.save = null;
    await vi.advanceTimersByTimeAsync(1000);
    expect(sessions).toEqual([{ profile: null, profiles: [] }]);
    expect(storage.has('treat-time:save:p1')).toBe(false);
  });

  it('keeps unsent progress when only this device was unlinked', async () => {
    const sync = await start();
    server.linked = false;
    await comeBack();
    expect(sessions).toEqual([{ profile: null, profiles: [profile] }]);
    sync.update(win(1));
    sync.stop();
    expect(storage.has('treat-time:save:p1')).toBe(true);
  });
});

describe('reset', () => {
  it('clears this device and the server, and stays cleared', async () => {
    const sync = await start();
    sync.update(win(4));
    await sync.reset();
    expect(sync.getSnapshot().save).toEqual({ ...emptySave(), resetEpoch: 1 });
    await vi.advanceTimersByTimeAsync(5000);
    await comeBack();
    sync.stop();
    const reopened = await start();
    await vi.advanceTimersByTimeAsync(5000);
    expect(reopened.getSnapshot().save).toEqual({ ...emptySave(), resetEpoch: 1 });
    expect(server.save).toEqual({ ...emptySave(), resetEpoch: 1 });
  });

  it('is adopted by another device instead of merging its old progress back', async () => {
    const other = await start();
    other.update(win(9));
    await vi.advanceTimersByTimeAsync(1000);
    resetServer();
    await comeBack();
    await vi.advanceTimersByTimeAsync(5000);
    expect(other.getSnapshot().save).toEqual({ ...emptySave(), resetEpoch: 1 });
    expect(server.save).toEqual({ ...emptySave(), resetEpoch: 1 });
  });

  it('beats progress that another device made offline before it heard of the reset', async () => {
    const other = await start();
    server.online = false;
    other.update(win(9));
    await vi.advanceTimersByTimeAsync(1000);
    resetServer();
    server.online = true;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(other.getSnapshot().save).toEqual({ ...emptySave(), resetEpoch: 1 });
    other.update(win(1));
    await vi.advanceTimersByTimeAsync(1000);
    expect(server.save).toEqual(win(1)({ ...emptySave(), resetEpoch: 1 }));
  });

  it('changes nothing while the server is unreachable', async () => {
    const sync = await start();
    sync.update(win(1));
    server.online = false;
    await expect(sync.reset()).rejects.toThrow('cannot be reached');
    expect(sync.getSnapshot().save.progress.highestLevel).toBe(2);
  });
});

describe('recordEndlessTurn', () => {
  it('stores the Zen board and records in a form the server accepts', async () => {
    const turn = chooseTurn(createEndlessGame('zen', 3))!;
    const sync = await start();
    sync.update((s) => recordEndlessTurn(s, turn));
    await vi.advanceTimersByTimeAsync(1000);
    expect(server.save!.zen).toEqual(JSON.parse(JSON.stringify(turn.state)));
    expect(server.save!.endless).toMatchObject({
      zenBestScore: turn.state.score,
      scoreAttackBest: 0,
      longestChain: turn.chainLength,
    });
  });

  it('leaves the Zen board alone in Score Attack', () => {
    const turn = chooseTurn(createEndlessGame('score', 3))!;
    const save = recordEndlessTurn(emptySave(), turn);
    expect(save.zen).toBeNull();
    expect(save.endless).toMatchObject({ zenBestScore: 0, scoreAttackBest: turn.state.score });
  });
});
