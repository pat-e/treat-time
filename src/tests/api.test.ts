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
});

describe('health', () => {
  it('reports ok with the version', async () => {
    const res = await request(app).get('/api/health').expect(200);
    expect(res.body).toEqual({ status: 'ok', db: 'ok', version: '9.9.9' });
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

  it('deletes a profile together with its save', async () => {
    const id = await create();
    await request(app).put(`/api/profiles/${id}/save`).send(played()).expect(200);
    await request(app).delete(`/api/profiles/${id}`).expect(204);
    await request(app).delete(`/api/profiles/${id}`).expect(404);
    await request(app).get(`/api/profiles/${id}/save`).expect(404);
    expect(store.listProfiles()).toEqual([]);
  });
});

describe('saves', () => {
  it('starts empty and remembers the profile in a cookie', async () => {
    const id = await create();
    const res = await request(app).get(`/api/profiles/${id}/save`).expect(200);
    expect(res.body).toEqual(emptySave());
    expect(res.headers['set-cookie'][0]).toContain(`treat_time_profile=${id}`);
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

  it.each([
    ['nothing useful', {}],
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
});

describe('files on disk', () => {
  let dir: string;
  beforeEach(() => (dir = fs.mkdtempSync(path.join(os.tmpdir(), 'treat-time-'))));
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  it('creates the data directory, uses WAL and survives a restart', () => {
    const file = path.join(dir, 'nested', 'treat-time.db');
    const first = new Store(file);
    const { id } = first.createProfile({ name: 'Pat', catName: 'Mochi', coat: 'tabby' });
    first.putSave(id, played());
    expect(fs.existsSync(`${file}-wal`)).toBe(true);
    first.close();
    const second = new Store(file);
    expect(second.getSave(id)).toEqual(played());
    second.close();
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
