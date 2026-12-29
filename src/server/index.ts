import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { Store } from './db.js';

const here = path.dirname(fileURLToPath(import.meta.url));

/** package.json sits one level up in development and two levels up once compiled. */
function readVersion(): string {
  for (const dir of ['..', '../..']) {
    const file = path.resolve(here, dir, 'package.json');
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8')).version;
  }
  return 'unknown';
}

const port = Number(process.env.PORT || 8080);
const host = process.env.HOST || '0.0.0.0';
const dbFile = path.join(process.env.DATA_DIR || './data', 'treat-time.db');
const store = new Store(dbFile);
const app = createApp({
  store,
  version: readVersion(),
  clientDir: path.resolve(here, '../client'),
  admin: { user: process.env.ADMIN_USER || 'admin', password: process.env.ADMIN_PASSWORD ?? '' },
});

const server = app.listen(port, host, (err?: Error) => {
  if (err) {
    console.error(err);
    process.exit(1);
  }
  console.log(`Treat Time ${readVersion()} is listening on port ${port} (database: ${dbFile})`);
});

function shutdown(): void {
  server.close(() => {
    store.close();
    process.exit(0);
  });
  server.closeIdleConnections();
  // Do not let a lingering keep-alive connection block `docker stop`.
  setTimeout(() => {
    store.close();
    process.exit(0);
  }, 3000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
