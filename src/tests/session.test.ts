import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../server/app';
import { Store } from '../server/db';
import { describeDevice } from '../server/device';
import { emptySave } from '../server/saveSchema';

const UUID = /^[0-9a-f-]{36}$/;
const SAVE = { progress: { highestLevel: 5, levels: { 4: { stars: 3, score: 900 } } } };
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const MAC =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Safari/605.1.15';

let store: Store;
let app: ReturnType<typeof createApp>;
beforeEach(() => {
  store = new Store(':memory:');
  app = createApp({ store, version: '1' });
});
afterEach(() => store.close());

/** An agent keeps cookies, like a browser does. */
const device = () => request.agent(app);
const select = (agent: ReturnType<typeof device>, body: object) =>
  agent.post('/api/session/select').send(body);
const cookieOf = (res: request.Response): string => res.headers['set-cookie']?.[0] ?? '';

describe('first visit', () => {
  it('lists nobody on the very first run, then everybody', async () => {
    const first = await request(app).get('/api/session').expect(200);
    expect(first.body).toEqual({ profile: null, profiles: [] });
    expect(cookieOf(first)).toBe('');
    await select(device(), { name: 'Anna', catName: 'Miso', coat: 'calico' }).expect(200);
    const second = await request(app).get('/api/session').expect(200);
    expect(second.body).toMatchObject({
      profile: null,
      profiles: [{ name: 'Anna', catName: 'Miso', coat: 'calico', highestLevel: 1, totalStars: 0 }],
    });
  });

  it('creates a player and links the device', async () => {
    const phone = device();
    const res = await select(phone, { name: 'Anna' }).expect(200);
    expect(res.body).toMatchObject({ profile: { name: 'Anna', catName: 'Mochi' }, save: emptySave() });
    expect(res.body.deviceToken).toMatch(UUID);
    const again = await phone.get('/api/session').expect(200);
    expect(again.body.profile.id).toBe(res.body.profile.id);
    expect(again.body.deviceToken).toBe(res.body.deviceToken);
  });

  it('continues an existing game by id or by name in any case, without changing the cat', async () => {
    const { profile } = (await select(device(), { name: 'Anna', catName: 'Miso' })).body;
    await request(app).put(`/api/profiles/${profile.id}/save`).send(SAVE).expect(200);
    for (const body of [{ profileId: profile.id }, { name: 'aNNA', catName: 'Other' }]) {
      const res = await select(device(), body).expect(200);
      expect(res.body.profile).toMatchObject({ id: profile.id, name: 'Anna', catName: 'Miso' });
      expect(res.body.save.progress).toEqual(SAVE.progress);
    }
    expect(store.listProfiles()).toHaveLength(1);
    expect(store.listAdminProfiles()[0].devices).toHaveLength(3);
  });

  it('rejects unknown profiles and useless bodies', async () => {
    await select(device(), { profileId: 'nope' }).expect(404);
    await select(device(), {}).expect(400);
    await select(device(), { name: '  ' }).expect(400);
    await request(app).post('/api/session/select').expect(400);
    expect(store.listProfiles()).toHaveLength(0);
  });
});

describe('device token', () => {
  it('lives in a one-year HttpOnly cookie, which is Secure behind HTTPS only', async () => {
    const plain = cookieOf(await select(device(), { name: 'Anna' }));
    expect(plain).toMatch(/^treat_time_device=[0-9a-f-]{36};/);
    expect(plain).toContain('Max-Age=31536000');
    expect(plain).toContain('HttpOnly');
    expect(plain).toContain('SameSite=Lax');
    expect(plain).not.toContain('Secure');
    const proxied = await select(device(), { name: 'Anna' }).set('X-Forwarded-Proto', 'https');
    expect(cookieOf(proxied)).toContain('Secure');
  });

  it('works as a header when the cookie is gone, and restores the cookie', async () => {
    const { deviceToken } = (await select(device(), { name: 'Anna' })).body;
    const bare = await request(app).get('/api/session').set('X-Device-Token', deviceToken);
    expect(bare.body.profile.name).toBe('Anna');
    expect(cookieOf(bare)).toContain(deviceToken);
    const staleCookie = await request(app)
      .get('/api/session')
      .set('Cookie', 'other=1; treat_time_device=00000000-0000-4000-8000-000000000000')
      .set('X-Device-Token', deviceToken);
    expect(staleCookie.body.profile.name).toBe('Anna');
  });

  it('ignores made-up tokens', async () => {
    const res = await select(device(), { name: 'Anna' }).set('X-Device-Token', 'guess');
    expect(res.body.deviceToken).toMatch(UUID);
    const other = await request(app).get('/api/session').set('X-Device-Token', 'guess');
    expect(other.body.profile).toBeNull();
  });

  it('updates last_seen_at on every visit', async () => {
    const phone = device();
    await select(phone, { name: 'Anna' });
    const seen = () => store.listAdminProfiles()[0].devices[0].lastSeenAt;
    const before = seen();
    await new Promise((resolve) => setTimeout(resolve, 5));
    await phone.get('/api/session').expect(200);
    expect(seen() > before).toBe(true);
  });

  it('moves to another player instead of linking twice', async () => {
    const phone = device();
    const first = (await select(phone, { name: 'Anna' })).body;
    const second = (await select(phone, { name: 'Pat' })).body;
    expect(second.deviceToken).toBe(first.deviceToken);
    const devices = store.listAdminProfiles().map((p) => [p.name, p.devices.length]);
    expect(Object.fromEntries(devices)).toEqual({ Anna: 0, Pat: 1 });
  });
});

describe('switching players', () => {
  it('unlinks only this device and clears its cookie', async () => {
    const phone = device();
    const tablet = device();
    const { deviceToken } = (await select(phone, { name: 'Anna' })).body;
    await select(tablet, { name: 'Anna' });
    const res = await phone.post('/api/session/unlink').expect(200);
    expect(res.body).toMatchObject({ profile: null, profiles: [{ name: 'Anna' }] });
    expect(cookieOf(res)).toMatch(/^treat_time_device=;.*Expires=Thu, 01 Jan 1970/);
    expect((await phone.get('/api/session')).body.profile).toBeNull();
    const byHeader = await request(app).get('/api/session').set('X-Device-Token', deviceToken);
    expect(byHeader.body.profile).toBeNull();
    expect((await tablet.get('/api/session')).body.profile.name).toBe('Anna');
  });
});

describe('device labels', () => {
  it.each([
    [IPHONE, 5, false, 'iPhone · Safari'],
    [IPHONE, 5, true, 'iPhone · app'],
    [MAC, 0, false, 'Mac · Safari'],
    [MAC, 5, true, 'iPad · app'],
    ['Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537.36', 0, false, 'Windows · Chrome'],
    ['Mozilla/5.0 (Windows NT 10.0) Chrome/130.0 Safari/537.36 Edg/130.0', 0, false, 'Windows · Edge'],
    ['curl/8', 0, false, 'Unknown device'],
  ])('describes %s (%i, %s)', (agent, touch, installed, label) => {
    expect(describeDevice(agent, touch, installed)).toBe(label);
  });

  it('prefers what the browser says and falls back to the user agent', async () => {
    await select(device(), { name: 'Anna', deviceLabel: 'iPad · app' }).set('User-Agent', MAC);
    await select(device(), { name: 'Pat', deviceLabel: ' ' }).set('User-Agent', IPHONE);
    const labels = store.listAdminProfiles().map((p) => [p.name, p.devices[0].label]);
    expect(Object.fromEntries(labels)).toEqual({ Anna: 'iPad · app', Pat: 'iPhone · Safari' });
  });
});
