import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../server/app';
import { Store } from '../server/db';

const APP_ORIGINS = [
  'capacitor://localhost',
  'ionic://localhost',
  'http://localhost',
  'https://localhost',
];
const OTHER_ORIGINS = [
  'https://example.com',
  'http://localhost:5173',
  'https://localhost.example.com',
  'capacitor://example.com',
  'null',
];

let store: Store;
let app: ReturnType<typeof createApp>;
beforeEach(() => {
  store = new Store(':memory:');
  app = createApp({ store, version: '1' });
});
afterEach(() => store.close());

const corsHeaders = (res: request.Response): string[] =>
  Object.keys(res.headers).filter((name) => name.startsWith('access-control-'));

describe('mobile app origins', () => {
  it.each(APP_ORIGINS)('may read answers and send preflights: %s', async (origin) => {
    for (const path of ['/api/health', '/healthz', '/api/session', '/api/unknown']) {
      const res = await request(app).get(path).set('Origin', origin);
      expect(res.headers['access-control-allow-origin']).toBe(origin);
      expect(res.headers.vary).toContain('Origin');
      expect(res.headers['access-control-allow-credentials']).toBeUndefined();
    }
    const preflight = await request(app)
      .options('/api/profiles/p1/save')
      .set('Origin', origin)
      .set('Access-Control-Request-Method', 'PUT')
      .set('Access-Control-Request-Headers', 'content-type,x-device-token')
      .expect(204);
    expect(preflight.headers).toMatchObject({
      'access-control-allow-origin': origin,
      'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
      'access-control-allow-headers': 'Content-Type, X-Device-Token',
    });
  });

  it('can change data although web views call the requests cross-site', async () => {
    const send = (path: string, origin: string) =>
      request(app)
        .post(path)
        .set('Origin', origin)
        .set('Sec-Fetch-Site', 'cross-site')
        .send({ name: 'Anna' });
    await send('/api/session/select', 'https://localhost').expect(200);
    await send('/api/session/select', 'https://example.com').expect(403);
    // Admin actions stay limited to the admin panel itself.
    const { id } = store.listProfiles()[0];
    await send(`/api/admin/profiles/${id}/reset`, 'https://localhost').expect(403);
    await send(`/api/ADMIN/profiles/${id}/reset`, 'https://localhost').expect(403);
  });

  it('keeps answers to errors readable', async () => {
    const res = await request(app)
      .put('/api/profiles/nope/save')
      .set('Origin', 'capacitor://localhost')
      .send({ settings: { muted: true } })
      .expect(404);
    expect(res.headers['access-control-allow-origin']).toBe('capacitor://localhost');
  });
});

describe('all other origins', () => {
  it.each(OTHER_ORIGINS)('get no CORS headers: %s', async (origin) => {
    expect(corsHeaders(await request(app).get('/api/health').set('Origin', origin))).toEqual([]);
    expect(corsHeaders(await request(app).options('/api/session').set('Origin', origin))).toEqual([]);
  });

  it('see the same answer as before', async () => {
    const plain = await request(app).get('/api/health').expect(200);
    expect(corsHeaders(plain)).toEqual([]);
    expect(plain.headers.vary).toBeUndefined();
  });
});
