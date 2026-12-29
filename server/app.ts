import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type { Store } from './db.js';
import {
  PROFILE_COOKIE,
  ValidationError,
  parseNewProfile,
  parseProfilePatch,
  parseSaveInput,
} from './saveSchema.js';

const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000;

export interface AppOptions {
  store: Store;
  version: string;
  /** Directory with the compiled frontend; omitted in tests and during development. */
  clientDir?: string;
}

export function createApp({ store, version, clientDir }: AppOptions): express.Express {
  const app = express();
  app.disable('x-powered-by');
  // Nginx Proxy Manager terminates HTTPS in front of the container.
  app.set('trust proxy', true);
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
  });

  const api = express.Router();
  api.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  api.use(express.json({ limit: '2mb' }));

  const notFound = (res: Response): void => {
    res.status(404).json({ error: 'Profile not found' });
  };

  api.get('/health', (_req, res) => {
    const ok = store.isHealthy();
    res
      .status(ok ? 200 : 503)
      .json({ status: ok ? 'ok' : 'error', db: ok ? 'ok' : 'error', version });
  });

  api.get('/profiles', (_req, res) => {
    res.json(store.listProfiles());
  });

  api.post('/profiles', (req, res) => {
    res.status(201).json(store.createProfile(parseNewProfile(req.body)));
  });

  api.patch('/profiles/:id', (req, res) => {
    const profile = store.updateProfile(req.params.id, parseProfilePatch(req.body));
    if (!profile) return notFound(res);
    res.json(profile);
  });

  api.delete('/profiles/:id', (req, res) => {
    if (!store.deleteProfile(req.params.id)) return notFound(res);
    res.status(204).end();
  });

  api.get('/profiles/:id/save', (req, res) => {
    const save = store.getSave(req.params.id);
    if (!save) return notFound(res);
    // Loading a save is what "tap to play" does. A server-set cookie outlives the seven days
    // Safari grants to cookies written by scripts.
    res.cookie(PROFILE_COOKIE, req.params.id, {
      maxAge: ONE_YEAR_MS,
      sameSite: 'lax',
      secure: req.secure,
      path: '/',
    });
    res.json(save);
  });

  api.put('/profiles/:id/save', (req, res) => {
    const save = store.putSave(req.params.id, parseSaveInput(req.body));
    if (!save) return notFound(res);
    res.json(save);
  });

  api.use((_req, res) => {
    res.status(404).json({ error: 'Unknown API endpoint' });
  });

  api.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ValidationError) {
      res.status(400).json({ error: err.message });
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
