import path from 'node:path';
import { createDatabase } from './db/database.js';
import { createApp } from './app.js';

const PORT = Number(process.env.PORT ?? 3001);
const DB_PATH = process.env.DB_PATH ?? path.resolve(process.cwd(), 'archive.sqlite');
const UPLOADS_DIR = process.env.UPLOADS_DIR ?? path.resolve(process.cwd(), 'uploads');
const FRONTEND_ORIGIN = process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173';
const LOGIN_RATE_LIMIT_MAX = process.env.LOGIN_RATE_LIMIT_MAX
  ? Number(process.env.LOGIN_RATE_LIMIT_MAX)
  : undefined;

const db = createDatabase(DB_PATH);
const app = createApp({
  db,
  uploadsDir: UPLOADS_DIR,
  frontendOrigin: FRONTEND_ORIGIN,
  loginRateLimitMax: LOGIN_RATE_LIMIT_MAX,
});

const server = app.listen(PORT, () => {
  console.log(`Safe File Archive API nasłuchuje na http://localhost:${PORT}`);
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
