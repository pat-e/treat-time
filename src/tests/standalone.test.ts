import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => vi.stubEnv('VITE_STANDALONE', 'true'));

import { createApp } from '../server/app';
import { Store } from '../server/db';
import { emptySave, type SaveData } from '../server/saveSchema';
import { api, type ClientSession } from '../client/state/api';
import { SaveSync } from '../client/state/saveSync';
import { connectServer, disconnectServer, parseServerUrl } from '../client/state/standalone';
import { readCachedProfile, readLocalSave, readServerUrl } from '../client/state/storage';

const HOME = 'http://192.168.1.50:8080';

let storage: Map<string, string>;
let online: boolean;
let calls: { method: string; url: string; init: RequestInit }[];
let store: Store;
let syncs: SaveSync[];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  storage = new Map();
  online = true;
  calls = [];
  syncs = [];
  store = new Store(':memory:');
  const app = createApp({ store, version: '1' });
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }));
  vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Linux; Android 15)', maxTouchPoints: 5 });
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => storage.get(k) ?? null,
    setItem: (k: string, v: string) => void storage.set(k, v),
    removeItem: (k: string) => void storage.delete(k),
  });
  /** Behaves like the web view: passes requests on to a real server and enforces CORS. */
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const method = init.method!;
    calls.push({ method, url, init });
    if (!online || !url.startsWith(`${HOME}/`)) throw new TypeError('network down');
    const path = url.slice(HOME.length);
    const verb = method.toLowerCase() as 'get' | 'post' | 'put' | 'patch';
    const res = await request(app)
      [verb](path)
      .set({ ...(init.headers as Record<string, string>), Origin: 'https://localhost' })
      .set('Sec-Fetch-Site', 'cross-site')
      .send(init.body as string | undefined);
    if (res.headers['access-control-allow-origin'] !== 'https://localhost') {
      throw new TypeError('blocked by CORS');
    }
    return new Response(res.text, { status: res.status });
  });
});
afterEach(() => {
  syncs.forEach((sync) => sync.stop());
  store.close();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const player = (name: string, catName = 'Mochi') => ({ name, catName, coat: 'tabby' as const });
const win = (level: number) => (s: SaveData): SaveData => ({
  ...s,
  progress: {
    highestLevel: Math.max(s.progress.highestLevel, level + 1),
    levels: { ...s.progress.levels, [level]: { stars: 2, score: 500 } },
  },
});
const names = (session: ClientSession): string[] =>
  session.profile ? [] : session.profiles.map((p) => p.name).sort();
/** Real requests need real time, retries of SaveSync need fake time. */
const until = (check: () => void): Promise<void> =>
  vi.waitFor(async () => {
    await vi.advanceTimersByTimeAsync(500);
    check();
  });
const play = (session: ClientSession): { sync: SaveSync; sessions: ClientSession[] } => {
  const sessions: ClientSession[] = [];
  const sync = new SaveSync({
    profileId: session.profile!.id,
    remote: session.offline ? null : session.profile && session.save,
    onSession: (s) => void sessions.push(s),
  });
  syncs.push(sync);
  sync.start();
  return { sync, sessions };
};
const serverSave = (name: string): SaveData => store.getSave(store.findProfileByName(name)!.id)!;

describe('without a home server', () => {
  it('starts with an empty household and never uses the network', async () => {
    expect(await api.session()).toEqual({ profile: null, profiles: [] });
    const session = await api.selectProfile(player('Anna', 'Miso'));
    expect(session).toMatchObject({
      profile: { name: 'Anna', catName: 'Miso', coat: 'tabby', highestLevel: 1 },
      save: emptySave(),
    });
    expect((await api.session()).profile?.id).toBe(session.profile!.id);
    expect(calls).toEqual([]);
  });

  it('keeps several players and their progress apart', async () => {
    const anna = await api.selectProfile(player('Anna'));
    await api.putSave(anna.profile!.id, win(4)(emptySave()));
    expect(names(await api.unlink())).toEqual(['Anna']);
    vi.advanceTimersByTime(1000);
    const pat = await api.selectProfile(player('Pat'));
    expect(pat.profile!.id).not.toBe(anna.profile!.id);
    expect(pat).toMatchObject({ save: emptySave() });

    const list = await api.unlink();
    expect(list).toMatchObject({
      profile: null,
      profiles: [
        { name: 'Pat', highestLevel: 1, totalStars: 0 },
        { name: 'Anna', highestLevel: 5, totalStars: 2 },
      ],
    });
    const byId = await api.selectProfile({ profileId: anna.profile!.id });
    expect(byId).toMatchObject({ profile: { name: 'Anna' }, save: win(4)(emptySave()) });
    // The same name continues the same game, as it does on a server.
    const byName = await api.selectProfile(player('aNNA', 'Other'));
    expect(byName.profile).toMatchObject({ id: anna.profile!.id, catName: 'Mochi' });
    await expect(api.selectProfile({ profileId: 'nope' })).rejects.toThrow('not played');
  });

  it('renames players, but not to a name that is taken', async () => {
    await api.selectProfile(player('Pat'));
    const { profile } = await api.selectProfile(player('Anna'));
    const renamed = await api.updateProfile(profile!.id, player('Ann', 'Miso'));
    expect(renamed).toMatchObject({ id: profile!.id, name: 'Ann', catName: 'Miso' });
    expect((await api.session()).profile?.name).toBe('Ann');
    await expect(api.updateProfile(profile!.id, { name: 'PAT' })).rejects.toThrow(
      'Somebody already plays as Pat',
    );
  });

  it('saves and resets progress for good', async () => {
    const session = await api.selectProfile(player('Anna'));
    const { sync } = play(session);
    sync.update((s) => ({ ...win(3)(s), settings: { muted: true }, settingsUpdatedAt: 5 }));
    await vi.advanceTimersByTimeAsync(1000);
    expect(sync.getSnapshot()).toMatchObject({ status: 'synced' });
    expect(await api.session()).toMatchObject({ save: { progress: { highestLevel: 4 } } });

    await sync.reset();
    const fresh = { ...emptySave(), settings: { muted: true }, settingsUpdatedAt: 5, resetEpoch: 1 };
    expect(sync.getSnapshot()).toMatchObject({ status: 'synced', save: fresh });
    sync.stop();
    expect(await api.session()).toMatchObject({ save: fresh, profile: { highestLevel: 1 } });
    expect(calls).toEqual([]);
  });
});

describe('parseServerUrl', () => {
  it.each([
    ['https://treats.example.com', 'https://treats.example.com'],
    ['  http://192.168.1.50:8080/ ', 'http://192.168.1.50:8080'],
    ['HTTPS://Treats.Example.com///', 'https://treats.example.com'],
    ['http://[fd00::1]:8080/', 'http://[fd00::1]:8080'],
    ['https://example.com/treats/?a=1#top', 'https://example.com/treats'],
  ])('normalizes %s', (input, url) => {
    expect(parseServerUrl(input)).toBe(url);
  });

  it.each(['', 'treats.example.com', '192.168.1.50:8080', 'ftp://nas', 'javascript:alert(1)'])(
    'requires a protocol: "%s"',
    (input) => {
      expect(() => parseServerUrl(input)).toThrow('must start with http:// or https://');
    },
  );

  it.each(['http://', 'https://a b', 'http://nas:99999'])('rejects "%s"', (input) => {
    expect(() => parseServerUrl(input)).toThrow('not a valid address');
  });

  it('rejects passwords, which would end up in local storage', () => {
    expect(() => parseServerUrl('https://pat:secret@nas')).toThrow('username or password');
  });
});

describe('with a home server', () => {
  it('uploads every player of this device and keeps their ids', async () => {
    const anna = (await api.selectProfile(player('Anna'))).profile!;
    await api.putSave(anna.id, win(4)(emptySave()));
    const pat = (await api.selectProfile(player('Pat'))).profile!;
    const session = await connectServer(`${HOME}/`);
    expect(readServerUrl()).toBe(HOME);
    expect(session.profile).toMatchObject({ id: pat.id, name: 'Pat' });
    expect(serverSave('Anna').progress.highestLevel).toBe(5);
    expect(store.listAdminProfiles().map((p) => [p.name, p.devices.length]).sort()).toEqual([
      ['Anna', 0],
      ['Pat', 1],
    ]);
    // Later requests identify the device with its token, and never with cookies.
    calls = [];
    await api.session();
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ method: 'GET', url: `${HOME}/api/session` });
    expect(calls[0].init.credentials).toBe('omit');
    expect(calls[0].init.headers).toHaveProperty('X-Device-Token');
  });

  it('combines the progress of both sides, however often each was reset', async () => {
    const known = store.findOrCreateProfile(player('Anna', 'Miso')).profile;
    store.putSave(known.id, win(9)(emptySave()));
    const { profile } = await api.selectProfile(player('anna'));
    await api.resetProgress(profile!.id);
    await api.putSave(profile!.id, win(2)((await api.session() as { save: SaveData }).save));
    const session = await connectServer(HOME);
    expect(session.profile).toMatchObject({ id: profile!.id, name: 'Anna', catName: 'Miso' });
    expect(Object.keys(serverSave('Anna').progress.levels)).toEqual(['2', '9']);
    expect(readLocalSave(profile!.id)).toEqual(serverSave('Anna'));
  });

  it('stays offline when nothing useful answers at the address', async () => {
    const { profile } = await api.selectProfile(player('Anna'));
    await expect(connectServer('nas:8080')).rejects.toThrow('must start with');
    await expect(connectServer('http://10.0.0.1')).rejects.toThrow('No Treat Time server answers');
    vi.stubGlobal('fetch', async () => new Response('<h1>Router</h1>'));
    await expect(connectServer(HOME)).rejects.toThrow('No Treat Time server answers');
    expect(readServerUrl()).toBeNull();
    expect((await api.session()).profile?.id).toBe(profile!.id);
  });

  it('plays on while the server is away and catches up on its own', async () => {
    await api.selectProfile(player('Anna'));
    const { sync } = play(await connectServer(HOME));
    online = false;
    sync.update(win(1));
    await until(() => expect(sync.getSnapshot().status).toBe('offline'));
    sync.update(win(2));
    expect(serverSave('Anna').progress.highestLevel).toBe(1);
    online = true;
    await until(() => expect(sync.getSnapshot().status).toBe('synced'));
    expect(serverSave('Anna').progress.highestLevel).toBe(3);
  });

  it('resets offline and passes that on instead of getting the old progress back', async () => {
    const { profile } = await api.selectProfile(player('Anna'));
    await api.putSave(profile!.id, win(7)(emptySave()));
    const { sync } = play(await connectServer(HOME));
    online = false;
    await sync.reset();
    expect(sync.getSnapshot().save.progress.highestLevel).toBe(1);
    await until(() => expect(sync.getSnapshot().status).toBe('offline'));
    online = true;
    await until(() => expect(sync.getSnapshot().status).toBe('synced'));
    expect(serverSave('Anna')).toEqual({ ...emptySave(), resetEpoch: 1 });
  });

  it('switches and adds players offline, and tells the server later', async () => {
    const anna = (await api.selectProfile(player('Anna'))).profile!;
    await connectServer(HOME);
    online = false;
    // Without an answer the current player goes on, see App and SaveSync.
    await expect(api.session()).rejects.toThrow('cannot be reached');
    expect(readCachedProfile()?.id).toBe(anna.id);
    expect(names(await api.unlink())).toEqual(['Anna']);
    expect(names(await api.session())).toEqual(['Anna']);
    const guest = await api.selectProfile(player('Guest'));
    expect(guest).toMatchObject({ offline: true, profile: { name: 'Guest' } });
    const { sync, sessions } = play(guest);
    sync.update(win(5));
    await api.updateProfile(guest.profile!.id, { catName: 'Biscuit' });

    online = true;
    await until(() => expect(sync.getSnapshot().status).toBe('synced'));
    expect(sessions.at(-1)?.profile).toMatchObject({
      id: guest.profile!.id,
      name: 'Guest',
      catName: 'Biscuit',
    });
    expect(serverSave('Guest').progress.highestLevel).toBe(6);
    expect(store.listAdminProfiles().map((p) => [p.name, p.devices.length]).sort()).toEqual([
      ['Anna', 0],
      ['Guest', 1],
    ]);
  });

  it('uploads what the previous player did offline, too', async () => {
    const pat = (await api.selectProfile(player('Pat'))).profile!;
    await api.selectProfile(player('Anna'));
    const { sync } = play(await connectServer(HOME));
    online = false;
    sync.update(win(6));
    // Switched right away, before the first upload was even tried.
    await api.unlink();
    sync.stop();
    await vi.advanceTimersByTimeAsync(10);
    await api.selectProfile({ profileId: pat.id });
    online = true;
    expect((await api.session()).profile?.name).toBe('Pat');
    expect(serverSave('Anna').progress.highestLevel).toBe(7);
  });

  it('passes on a new name that was chosen offline', async () => {
    const { profile } = await api.selectProfile(player('Anna'));
    await connectServer(HOME);
    online = false;
    expect(await api.updateProfile(profile!.id, { name: 'Ann' })).toMatchObject({ name: 'Ann' });
    online = true;
    expect((await api.session()).profile).toMatchObject({ id: profile!.id, name: 'Ann' });
    expect(store.listProfiles().map((p) => p.name)).toEqual(['Ann']);
  });

  it('forgets players that the household admin deleted', async () => {
    const { profile } = await api.selectProfile(player('Anna'));
    await api.putSave(profile!.id, win(3)(emptySave()));
    await connectServer(HOME);
    store.deleteProfile(store.findProfileByName('Anna')!.id);
    expect(await api.session()).toEqual({ profile: null, profiles: [] });
    expect(readLocalSave(profile!.id)).toBeNull();
    // The same while the app chose that player offline.
    const pat = (await api.selectProfile(player('Pat'))).profile!;
    online = false;
    await api.selectProfile({ profileId: pat.id });
    online = true;
    store.deleteProfile(store.findProfileByName('Pat')!.id);
    expect(await api.session()).toEqual({ profile: null, profiles: [] });
  });

  it('keeps everything after disconnecting, and finds the same players again', async () => {
    const { profile } = await api.selectProfile(player('Anna'));
    await connectServer(HOME);
    await api.putSave(profile!.id, win(3)(emptySave()));
    await api.session();
    disconnectServer();
    await vi.waitFor(() => expect(store.listAdminProfiles()[0].devices).toEqual([]));
    calls = [];
    expect(await api.session()).toMatchObject({
      profile: { id: profile!.id },
      save: { progress: { highestLevel: 4 } },
    });
    await api.updateProfile(profile!.id, { name: 'Annie' });
    expect(calls).toEqual([]);
    expect(serverSave('Anna').progress.highestLevel).toBe(4);

    await connectServer(HOME);
    expect(store.listProfiles().map((p) => p.name)).toEqual(['Annie']);
  });
});
