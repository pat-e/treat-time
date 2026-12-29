import express, { type RequestHandler } from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { Store } from './db.js';

export interface AdminCredentials {
  user: string;
  /** Empty: the admin panel is open to everyone who can reach the server. */
  password: string;
}

/** Hashing first gives both sides the same length, which `timingSafeEqual` requires. */
function safeEqual(a: string, b: string): boolean {
  const digest = (value: string): Buffer => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(a), digest(b));
}

export function requireAdmin({ user, password }: AdminCredentials): RequestHandler {
  return (req, res, next) => {
    if (!password) return next();
    const [scheme, encoded = ''] = (req.get('authorization') ?? '').split(' ');
    const given = Buffer.from(encoded, 'base64').toString('utf8');
    if (scheme.toLowerCase() === 'basic' && safeEqual(given, `${user}:${password}`)) return next();
    res.setHeader('WWW-Authenticate', 'Basic realm="Treat Time admin", charset="UTF-8"');
    res.setHeader('Cache-Control', 'no-store');
    res.status(401).json({ error: 'Admin password required' });
  };
}

export function adminRouter(store: Store): express.Router {
  const router = express.Router();
  const notFound = (res: express.Response): void => {
    res.status(404).json({ error: 'Profile not found' });
  };

  router.get('/profiles', (_req, res) => {
    res.json(store.listAdminProfiles());
  });

  router.delete('/profiles/:id', (req, res) => {
    if (!store.deleteProfile(req.params.id)) return notFound(res);
    res.status(204).end();
  });

  router.post('/profiles/:id/reset', (req, res) => {
    const save = store.resetProgress(req.params.id);
    if (!save) return notFound(res);
    res.json({ resetEpoch: save.resetEpoch });
  });

  router.post('/profiles/:id/unlink', (req, res) => {
    if (!store.getProfile(req.params.id)) return notFound(res);
    res.json({ unlinked: store.unlinkAllDevices(req.params.id) });
  });

  return router;
}
