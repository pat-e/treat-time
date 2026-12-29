import Database from 'better-sqlite3';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../server/app';
import { Store } from '../server/db';
import { emptySave, mergeSaves, type SaveData } from '../server/saveSchema';
import { createEndlessGame } from '../client/engine/game';

let store: Store;
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  store = new Store(':memory:');
  app = createApp({ store, version: '9.9.9' });
});
afterEach(() => {
  store.close();
  vi.restoreAllMocks();
});

const create = async (body: object = { name: 'Pat' }): Promise<string> =>
  (await request(app).post('/api/profiles').send(body).expect(201)).body.id;

const zen = JSON.parse(JSON.stringify(createEndlessGame('zen', 1)));

const played = (): SaveData => ({
  progress: {
    highestLevel: 4,
    levels: {
      1: { stars: 3, score: 900 },
      2: { stars: 2, score: 700 },
      3: { stars: 1, score: 300 },
    },
  },
  endless: {
    zenBestScore: 5000,
    zenBestLevel: 3,
    scoreAttackBest: 4200,
    longestChain: 11,
    totalLoops: 8,
  },
  settings: { muted: true },
  settingsUpdatedAt: 100,
  zen,
  zenUpdatedAt: 100,
  resetEpoch: 0,
});

describe('health', () => {
  it('reports ok with the version', async () => {
    const res = await request(app).get('/api/health').expect(200);
    expect(res.body).toEqual({ status: 'ok', db: 'ok', version: '9.9.9' });
    expect((await request(app).get('/healthz').expect(200)).body).toEqual(res.body);
  });

  it('reports a broken database', async () => {
    vi.spyOn(store, 'isHealthy').mockReturnValue(false);
    const res = await request(app).get('/api/health').expect(503);
    expect(res.body.db).toBe('error');
  });
});

describe('profiles', () => {
  it('creates with defaults and lists with a summary', async () => {
    const id = await create({ name: '  Pat   E ' });
    const res = await request(app).get('/api/profiles').expect(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({
      id,
      name: 'Pat E',
      catName: 'Mochi',
      coat: 'tuxedo',
      highestLevel: 1,
      totalStars: 0,
      zenBestScore: 0,
      scoreAttackBest: 0,
    });
  });

  it.each([
    [{}],
    [{ name: '   ' }],
    [{ name: 'x'.repeat(21) }],
    [{ name: 5 }],
    [{ name: 'Pat', coat: 'plaid' }],
    [{ name: 'Pat', catName: 'y'.repeat(50) }],
    [[]],
  ])('rejects %j', async (body) => {
    const res = await request(app).post('/api/profiles').send(body).expect(400);
    expect(res.body.error).toBeTypeOf('string');
    expect(store.listProfiles()).toHaveLength(0);
  });

  it('answers broken or non-JSON bodies with a 400', async () => {
    const post = (type: string, body: string) =>
      request(app).post('/api/profiles').set('Content-Type', type).send(body);
    await post('application/json', '{"name":').expect(400);
    await post('text/plain', '{"name":"Pat"}').expect(400);
  });

  it('updates only the given fields', async () => {
    const id = await create({ name: 'Pat', catName: 'Miso', coat: 'ginger' });
    const res = await request(app).patch(`/api/profiles/${id}`).send({ coat: 'calico' }).expect(200);
    expect(res.body).toMatchObject({ name: 'Pat', catName: 'Miso', coat: 'calico' });
    await request(app).patch(`/api/profiles/${id}`).send({}).expect(400);
    await request(app).patch('/api/profiles/nope').send({ name: 'A' }).expect(404);
  });

  it.each(['anna', ' ANNA ', 'Anna'])('finds the existing Anna for %j', async (name) => {
    const id = await create({ name: 'Anna', catName: 'Miso', coat: 'ginger' });
    const res = await request(app).post('/api/profiles').send({ name, catName: 'X' }).expect(200);
    expect(res.body).toMatchObject({ id, name: 'Anna', catName: 'Miso', coat: 'ginger' });
    expect(store.listProfiles()).toHaveLength(1);
  });

  it('ignores case beyond ASCII', async () => {
    const id = await create({ name: 'Zoë Ångström' });
    const res = await request(app).post('/api/profiles').send({ name: 'ZOË ÅNGSTRÖM' }).expect(200);
    expect(res.body.id).toBe(id);
  });

  it('refuses to rename a player to a name in use, but not to recase their own', async () => {
    const id = await create({ name: 'Pat' });
    await create({ name: 'Anna' });
    const rename = (name: string) => request(app).patch(`/api/profiles/${id}`).send({ name });
    expect((await rename('ANNA').expect(409)).body.error).toContain('Anna');
    expect((await rename('PAT').expect(200)).body.name).toBe('PAT');
    await rename('Kim').expect(200);
    await request(app).post('/api/profiles').send({ name: 'pat' }).expect(201);
  });

  it('leaves deletion to the admin panel', async () => {
    const id = await create();
    await request(app).delete(`/api/profiles/${id}`).expect(404);
    expect(store.listProfiles()).toHaveLength(1);
  });
});

describe('saves', () => {
  it('starts empty', async () => {
    const id = await create();
    const res = await request(app).get(`/api/profiles/${id}/save`).expect(200);
    expect(res.body).toEqual(emptySave());
  });

  it('round-trips everything, including the Zen board', async () => {
    const id = await create();
    await request(app).put(`/api/profiles/${id}/save`).send(played()).expect(200);
    const res = await request(app).get(`/api/profiles/${id}/save`).expect(200);
    expect(res.body).toEqual(played());
    const [summary] = (await request(app).get('/api/profiles')).body;
    expect(summary).toMatchObject({
      highestLevel: 4,
      totalStars: 6,
      zenBestScore: 5000,
      scoreAttackBest: 4200,
    });
  });

  it('accepts partial updates', async () => {
    const id = await create();
    const put = (body: object) => request(app).put(`/api/profiles/${id}/save`).send(body);
    await put(played()).expect(200);
    const res = await put({ settings: { muted: false }, settingsUpdatedAt: 200 }).expect(200);
    expect(res.body).toEqual({ ...played(), settings: { muted: false }, settingsUpdatedAt: 200 });
    const cleared = await put({ zen: null, zenUpdatedAt: 300 }).expect(200);
    expect(cleared.body.zen).toBeNull();
  });

  it('never loses progress to a stale device', async () => {
    const id = await create();
    await request(app).put(`/api/profiles/${id}/save`).send(played()).expect(200);
    const stale = { ...emptySave(), zenUpdatedAt: 50, settingsUpdatedAt: 50 };
    const res = await request(app).put(`/api/profiles/${id}/save`).send(stale).expect(200);
    expect(res.body).toEqual(played());
  });

  it('never brings progress back after a reset', async () => {
    const id = await create();
    const put = (body: object) => request(app).put(`/api/profiles/${id}/save`).send(body);
    await put(played()).expect(200);
    const res = await request(app).post(`/api/profiles/${id}/reset`).expect(200);
    const fresh = {
      ...emptySave(),
      settings: { muted: true },
      settingsUpdatedAt: 100,
      resetEpoch: 1,
    };
    expect(res.body).toEqual(fresh);
    // Another device still holds the old save, with a newer clock.
    expect((await put({ ...played(), zenUpdatedAt: 1e12 }).expect(200)).body).toEqual(fresh);
    // So does one that runs an older version of the app and knows nothing about epochs.
    const { resetEpoch: _, ...legacy } = played();
    expect((await put(legacy).expect(200)).body).toEqual(fresh);
    expect((await request(app).get('/api/profiles')).body[0]).toMatchObject({
      name: 'Pat',
      highestLevel: 1,
      totalStars: 0,
      zenBestScore: 0,
      scoreAttackBest: 0,
    });
    // Progress made since then counts again.
    const again = { ...played(), resetEpoch: 1 };
    expect((await put(again).expect(200)).body).toEqual(again);
    expect(
      (await request(app).post(`/api/profiles/${id}/reset`).expect(200)).body.resetEpoch,
    ).toBe(2);
    await request(app).post('/api/profiles/nope/reset').expect(404);
  });

  it.each([
    ['nothing useful', {}],
    ['only an epoch', { resetEpoch: 3 }],
    ['a negative epoch', { ...played(), resetEpoch: -1 }],
    ['negative scores', { ...played(), endless: { ...played().endless, zenBestScore: -1 } }],
    ['four stars', { progress: { highestLevel: 2, levels: { 1: { stars: 4, score: 1 } } } }],
    ['odd level keys', { progress: { highestLevel: 2, levels: { abc: { stars: 1, score: 1 } } } }],
    ['level zero', { progress: { highestLevel: 0, levels: {} } }],
    ['a string for muted', { settings: { muted: 'yes' } }],
    ['a truncated board', { zen: { ...zen, board: { ...zen.board, cells: [] } } }],
    ['a finished zen game', { zen: { ...zen, status: 'lost' } }],
    ['another mode', { zen: { ...zen, mode: 'campaign' } }],
  ])('rejects %s', async (_name, body) => {
    const id = await create();
    await request(app).put(`/api/profiles/${id}/save`).send(body).expect(400);
    expect(store.getSave(id)).toEqual(emptySave());
  });

  it('answers 404 for unknown profiles and endpoints', async () => {
    await request(app).put('/api/profiles/nope/save').send(played()).expect(404);
    const res = await request(app).get('/api/nope').expect(404);
    expect(res.type).toBe('application/json');
  });
});

describe('mergeSaves', () => {
  it('keeps the best of both sides', () => {
    const a = played();
    const b = emptySave();
    b.progress = {
      highestLevel: 3,
      levels: { 1: { stars: 1, score: 1200 }, 2: { stars: 3, score: 650 } },
    };
    b.endless.longestChain = 14;
    const merged = mergeSaves(a, b);
    expect(merged.progress).toEqual({
      highestLevel: 4,
      levels: {
        1: { stars: 3, score: 1200 },
        2: { stars: 3, score: 700 },
        3: { stars: 1, score: 300 },
      },
    });
    expect(merged.endless).toEqual({ ...a.endless, longestChain: 14 });
    expect(mergeSaves(b, a).progress).toEqual(merged.progress);
  });

  it('lets the newer epoch win as a whole, in both directions, except for settings', () => {
    const old = played();
    const fresh = { ...emptySave(), resetEpoch: 1 };
    const expected = { ...fresh, settings: old.settings, settingsUpdatedAt: 100 };
    expect(mergeSaves(old, fresh)).toEqual(expected);
    expect(mergeSaves(fresh, old)).toEqual(expected);
  });
});

describe('files on disk', () => {
  let dir: string;
  beforeEach(() => (dir = fs.mkdtempSync(path.join(os.tmpdir(), 'treat-time-'))));
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('creates the data directory, uses WAL and survives a restart', () => {
    const file = path.join(dir, 'nested', 'treat-time.db');
    const first = new Store(file);
    const { id } = first.findOrCreateProfile({
      name: 'Pat',
      catName: 'Mochi',
      coat: 'tabby',
    }).profile;
    first.putSave(id, played());
    expect(fs.existsSync(`${file}-wal`)).toBe(true);
    first.close();
    const second = new Store(file);
    expect(second.getSave(id)).toEqual(played());
    second.close();
  });

  it('upgrades a database from version 1.0, renaming duplicate players', () => {
    const file = path.join(dir, 'old.db');
    const old = new Database(file);
    old.exec(`
      CREATE TABLE profiles (id TEXT PRIMARY KEY, name TEXT NOT NULL, cat_name TEXT NOT NULL,
        coat TEXT NOT NULL, created_at INTEGER NOT NULL, last_played_at INTEGER NOT NULL);
      CREATE TABLE saves (
        profile_id TEXT PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
        highest_level INTEGER NOT NULL, total_stars INTEGER NOT NULL, levels TEXT NOT NULL,
        zen_best_score INTEGER NOT NULL, zen_best_level INTEGER NOT NULL,
        score_attack_best INTEGER NOT NULL, longest_chain INTEGER NOT NULL,
        total_loops INTEGER NOT NULL, settings TEXT NOT NULL,
        settings_updated_at INTEGER NOT NULL, zen TEXT, zen_updated_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL);
      INSERT INTO profiles VALUES
        ('a', 'Anna', 'Mochi', 'tabby', 1, 1), ('b', 'ANNA', 'Miso', 'ginger', 2, 2),
        ('c', 'anna 2', 'Tofu', 'calico', 3, 3), ('d', 'anna', 'Nori', 'calico', 4, 4);
      INSERT INTO saves VALUES
        ('a', 4, 6, '{"1":{"stars":3,"score":900}}', 1, 2, 3, 4, 5, '{"muted":true}', 9, NULL, 0, 1);
      PRAGMA user_version = 1;`);
    old.close();
    const upgraded = new Store(file);
    const names = Object.fromEntries(upgraded.listProfiles().map((p) => [p.id, p.name]));
    expect(names).toMatchObject({ a: 'Anna', c: 'anna 2' });
    expect(new Set(Object.values(names).map((n) => n.toLowerCase())).size).toBe(4);
    expect(upgraded.getSave('a')).toMatchObject({ progress: { highestLevel: 4 }, resetEpoch: 0 });
    upgraded.close();
  });

  it('serves the frontend with sensible fallbacks and caching', async () => {
    fs.mkdirSync(path.join(dir, 'assets'));
    fs.writeFileSync(path.join(dir, 'index.html'), '<title>Treat Time</title>');
    fs.writeFileSync(path.join(dir, 'assets', 'app-123.js'), '1');
    const web = createApp({ store, version: '1', clientDir: dir });
    const home = await request(web).get('/').expect(200);
    expect(home.text).toContain('Treat Time');
    expect(home.headers['cache-control']).toBe('no-cache');
    expect((await request(web).get('/some/page').expect(200)).text).toContain('Treat Time');
    const asset = await request(web).get('/assets/app-123.js').expect(200);
    expect(asset.headers['cache-control']).toContain('immutable');
    await request(web).get('/assets/gone.js').expect(404);
    await request(web).get('/gone.png').expect(404);
    await request(web).get('/api/gone').expect(404).expect('Content-Type', /json/);
  });
});
