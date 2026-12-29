import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptySave, mergeSaves, type SaveData } from '../server/saveSchema';
import { createEndlessGame } from '../client/engine/game';
import { chooseTurn } from '../client/engine/bot';
import { recordEndlessTurn } from '../client/screens/EndlessScreen';
import { SaveSync } from '../client/state/saveSync';

/** A tiny stand-in for the browser and the server. */
let server: { save: SaveData | null; online: boolean; puts: number };
let storage: Map<string, string>;
let gone: ReturnType<typeof vi.fn<() => void>>;

const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status });

beforeEach(() => {
  vi.useFakeTimers();
  server = { save: emptySave(), online: true, puts: 0 };
  storage = new Map();
  gone = vi.fn<() => void>();
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }));
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => void storage.set(k, v),
    removeItem: (k: string) => void storage.delete(k),
  });
  vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
    if (!server.online) throw new TypeError('network down');
    if (!server.save) return json(404, { error: 'Profile not found' });
    if (init.method === 'PUT') {
      server.puts++;
      server.save = mergeSaves(server.save, JSON.parse(String(init.body)));
    }
    return json(200, server.save);
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const start = async (): Promise<SaveSync> => {
  const sync = new SaveSync('p1', gone);
  sync.start();
  await vi.advanceTimersByTimeAsync(0);
  return sync;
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
    expect(sync.getSnapshot()).toMatchObject({ ready: true, status: 'synced' });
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

  it('forgets the local copy when the profile was deleted', async () => {
    storage.set('treat-time:save:p1', JSON.stringify(win(1)(emptySave())));
    server.save = null;
    await start();
    expect(gone).toHaveBeenCalledOnce();
    expect(storage.has('treat-time:save:p1')).toBe(false);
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
