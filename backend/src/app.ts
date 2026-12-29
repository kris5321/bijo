import express from 'express';
import cookieParser from 'cookie-parser';
import type { AppDatabase } from './db/database.js';
import { createAuthRouter } from './routes/auth.routes.js';

export interface AppConfig {
  db: AppDatabase;
  uploadsDir: string;
}

export function createApp(config: AppConfig) {
  const app = express();
  app.use(express.json({ limit: '50kb' }));
  app.use(cookieParser());

  app.use('/api/auth', createAuthRouter(config.db));

  return app;
}
