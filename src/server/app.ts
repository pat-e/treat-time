import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { adminRouter, requireAdmin, type AdminCredentials } from './admin.js';
import { appCors, isAppOrigin } from './cors.js';
import { NameTakenError, type Store } from './db.js';
import { describeDevice } from './device.js';
import {
  ValidationError,
  parseName,
  parseNewProfile,
  parseProfilePatch,
  parseSaveInput,
} from './saveSchema.js';
import { currentSession, selectProfile, unlinkSession } from './session.js';

const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;

export interface AppOptions {
  store: Store;
  version: string;
  /** Directory with the compiled frontend; omitted in tests and during development. */
  clientDir?: string;
  admin?: AdminCredentials;
}

export function createApp({
  store,
  version,
  clientDir,
  admin = { user: 'admin', password: '' },
}: AppOptions): express.Express {
  const app = express();
  app.disable('x-powered-by');
  // Nginx Proxy Manager terminates HTTPS in front of the container.
  app.set('trust proxy', true);
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
  });

  app.use(['/api', '/healthz'], appCors);

  const api = express.Router();
  api.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  // Browsers attach remembered admin credentials to requests from any website, so other sites
  // must not be able to trigger changes. The mobile apps are cross-site too, but never use /admin.
  api.use((req, res, next) => {
    const trusted = isAppOrigin(req) && !/^\/admin(\/|$)/i.test(req.path);
    if (req.method !== 'GET' && req.get('sec-fetch-site') === 'cross-site' && !trusted) {
      res.status(403).json({ error: 'Cross-site request refused' });
      return;
    }
    next();
  });
  api.use(express.json({ limit: '2mb' }));

  const notFound = (res: Response): void => {
    res.status(404).json({ error: 'Profile not found' });
  };

  const health = (_req: Request, res: Response): void => {
    const ok = store.isHealthy();
    res
      .status(ok ? 200 : 503)
      .json({ status: ok ? 'ok' : 'error', db: ok ? 'ok' : 'error', version });
  };
  api.get('/health', health);

  api.get('/session', (req, res) => {
    res.json(currentSession(store, req, res));
  });

  /** Binds this device to `{ profileId }`, or to `{ name, catName?, coat? }`, new or not. */
  api.post('/session/select', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const label =
      typeof body.deviceLabel === 'string' && body.deviceLabel.trim()
        ? parseName(body.deviceLabel.slice(0, 40), 'deviceLabel', 40)
        : describeDevice(req.get('user-agent') ?? '');
    const profile =
      body.profileId === undefined
        ? store.findOrCreateProfile(parseNewProfile(req.body)).profile
        : store.getProfile(String(body.profileId));
    if (!profile) return notFound(res);
    res.json(selectProfile(store, req, res, profile.id, label));
  });

  api.post('/session/unlink', (req, res) => {
    res.json(unlinkSession(store, req, res));
  });

  api.get('/profiles', (_req, res) => {
    res.json(store.listProfiles());
  });

  api.post('/profiles', (req, res) => {
    const { profile, created } = store.findOrCreateProfile(parseNewProfile(req.body));
    res.status(created ? 201 : 200).json(profile);
  });

  api.patch('/profiles/:id', (req, res) => {
    const profile = store.updateProfile(req.params.id, parseProfilePatch(req.body));
    if (!profile) return notFound(res);
    res.json(profile);
  });

  api.get('/profiles/:id/save', (req, res) => {
    const save = store.getSave(req.params.id);
    if (!save) return notFound(res);
    res.json(save);
  });

  api.post('/profiles/:id/reset', (req, res) => {
    const save = store.resetProgress(req.params.id);
    if (!save) return notFound(res);
    res.json(save);
  });

  api.put('/profiles/:id/save', (req, res) => {
    const save = store.putSave(req.params.id, parseSaveInput(req.body));
    if (!save) return notFound(res);
    res.json(save);
  });

  const adminOnly = requireAdmin(admin);
  api.use('/admin', adminOnly, adminRouter(store));

  api.use((_req, res) => {
    res.status(404).json({ error: 'Unknown API endpoint' });
  });

  api.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ValidationError) {
      res.status(400).json({ error: err.message });
      return;
    }
    if (err instanceof NameTakenError) {
      res.status(409).json({ error: err.message });
      return;
    }
    // Errors raised by the JSON body parser carry their own 4xx status.
    const status = (err as { status?: number }).status;
    if (typeof status === 'number' && status >= 400 && status < 500) {
      res.status(status).json({ error: status === 413 ? 'Save is too large' : 'Invalid JSON' });
      return;
    }
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });

  app.use('/api', api);
  app.get('/healthz', health);

  if (clientDir && fs.existsSync(path.join(clientDir, 'index.html'))) {
    // Vite fingerprints everything in /assets, so it can be cached forever.
    app.use(
      '/assets',
      express.static(path.join(clientDir, 'assets'), {
        immutable: true,
        maxAge: ONE_YEAR_MS,
        fallthrough: false,
      }),
    );
    app.get(['/admin', '/admin.html'], adminOnly, (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile('admin.html', { root: clientDir });
    });
    app.use(
      express.static(clientDir, {
        setHeaders: (res) => res.setHeader('Cache-Control', 'no-cache'),
      }),
    );
    app.get(/.*/, (req, res) => {
      // Missing files should stay 404s; only page navigations get the app shell.
      if (path.extname(req.path)) {
        res.status(404).type('txt').send('Not found');
        return;
      }
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile('index.html', { root: clientDir });
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status = (err as { status?: number }).status ?? 500;
    if (status >= 500) console.error(err);
    res.status(status).type('txt').send(status === 404 ? 'Not found' : 'Error');
  });

  return app;
}
