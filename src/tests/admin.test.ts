import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../server/app';
import { Store } from '../server/db';

const SAVE = {
  progress: { highestLevel: 5, levels: { 4: { stars: 3, score: 900 } } },
  endless: {
    zenBestScore: 5000,
    zenBestLevel: 3,
    scoreAttackBest: 4200,
    longestChain: 11,
    totalLoops: 8,
  },
};

let store: Store;
let dir: string;
beforeEach(() => {
  store = new Store(':memory:');
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'treat-time-admin-'));
  fs.writeFileSync(path.join(dir, 'index.html'), 'the game');
  fs.writeFileSync(path.join(dir, 'admin.html'), 'the admin panel');
});
afterEach(() => {
  store.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

const appWith = (password: string) =>
  createApp({ store, version: '1', clientDir: dir, admin: { user: 'boss', password } });

describe('without a password', () => {
  let app: ReturnType<typeof createApp>;
  let id: string;
  let phone: ReturnType<typeof request.agent>;
  beforeEach(async () => {
    app = appWith('');
    phone = request.agent(app);
    const res = await phone
      .post('/api/session/select')
      .send({ name: 'Anna', catName: 'Miso', coat: 'ginger', deviceLabel: 'iPhone · app' });
    id = res.body.profile.id;
    await phone.put(`/api/profiles/${id}/save`).send(SAVE).expect(200);
  });

  it('serves the panel and lists everything about each player except tokens', async () => {
    expect((await request(app).get('/admin').expect(200)).text).toBe('the admin panel');
    const res = await request(app).get('/api/admin/profiles').expect(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({
      id,
      name: 'Anna',
      catName: 'Miso',
      coat: 'ginger',
      highestLevel: 5,
      totalStars: 3,
      zenBestScore: 5000,
      zenBestLevel: 3,
      scoreAttackBest: 4200,
      devices: [{ label: 'iPhone · app' }],
    });
    expect(Date.now() - res.body[0].lastActiveAt).toBeLessThan(5000);
    const { deviceToken } = (await phone.get('/api/session')).body;
    expect(res.text).not.toContain(deviceToken);
  });

  it('deletes a profile with its save and devices', async () => {
    await request(app).delete(`/api/admin/profiles/${id}`).expect(204);
    await request(app).delete(`/api/admin/profiles/${id}`).expect(404);
    await request(app).get(`/api/profiles/${id}/save`).expect(404);
    expect((await phone.get('/api/session')).body).toEqual({ profile: null, profiles: [] });
    // The name is free again, and no old progress sticks to it.
    const again = await phone.post('/api/session/select').send({ name: 'Anna' }).expect(200);
    expect(again.body.save.progress.highestLevel).toBe(1);
    expect(again.body.profile.id).not.toBe(id);
  });

  it('resets progress for good but keeps the player and the devices', async () => {
    const res = await request(app).post(`/api/admin/profiles/${id}/reset`).expect(200);
    expect(res.body).toEqual({ resetEpoch: 1 });
    await phone.put(`/api/profiles/${id}/save`).send(SAVE).expect(200);
    const [profile] = (await request(app).get('/api/admin/profiles')).body;
    expect(profile).toMatchObject({
      name: 'Anna',
      highestLevel: 1,
      totalStars: 0,
      zenBestScore: 0,
      zenBestLevel: 0,
      scoreAttackBest: 0,
    });
    expect(profile.devices).toHaveLength(1);
    await request(app).post('/api/admin/profiles/nope/reset').expect(404);
  });

  it('unlinks devices without touching progress', async () => {
    const res = await request(app).post(`/api/admin/profiles/${id}/unlink`).expect(200);
    expect(res.body).toEqual({ unlinked: 1 });
    expect((await phone.get('/api/session')).body).toMatchObject({
      profile: null,
      profiles: [{ id, highestLevel: 5 }],
    });
    await request(app).post('/api/admin/profiles/nope/unlink').expect(404);
  });

  it('refuses changes requested by other websites', async () => {
    await request(app)
      .post(`/api/admin/profiles/${id}/reset`)
      .set('Sec-Fetch-Site', 'cross-site')
      .expect(403);
    expect(store.getSave(id)!.resetEpoch).toBe(0);
  });
});

describe('with a password', () => {
  const PASSWORD = 'tréat: jar';

  it('protects the panel and every admin endpoint', async () => {
    const app = appWith(PASSWORD);
    const { profile } = store.findOrCreateProfile({ name: 'Anna', catName: 'Miso', coat: 'tabby' });
    const base = `/api/admin/profiles`;
    const open = [
      () => request(app).get('/admin'),
      () => request(app).get('/admin/'),
      () => request(app).get('/admin.html'),
      () => request(app).get(base),
      () => request(app).delete(`${base}/${profile.id}`),
      () => request(app).post(`${base}/${profile.id}/reset`),
      () => request(app).post(`${base}/${profile.id}/unlink`),
      () => request(app).get('/api/admin/unknown'),
    ];
    for (const call of open) {
      const res = await call().expect(401);
      expect(res.headers['www-authenticate']).toContain('Basic realm=');
      await call().auth('boss', 'wrong').expect(401);
      await call().auth('admin', PASSWORD).expect(401);
      await call().set('Authorization', 'Bearer x').expect(401);
      await call().set('Authorization', 'Basic').expect(401);
    }
    expect(store.getSave(profile.id)!.resetEpoch).toBe(0);
    expect((await request(app).get('/admin').auth('boss', PASSWORD).expect(200)).text).toBe(
      'the admin panel',
    );
    await request(app).get(base).auth('boss', PASSWORD).expect(200);
    await request(app).delete(`${base}/${profile.id}`).auth('boss', PASSWORD).expect(204);
  });

  it('keeps the game and the health checks open', async () => {
    const app = appWith(PASSWORD);
    for (const url of ['/', '/api/health', '/healthz', '/api/session', '/api/profiles']) {
      await request(app).get(url).expect(200);
    }
  });
});
