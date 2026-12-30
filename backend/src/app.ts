import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import type { AppDatabase } from './db/database.js';
import { createAuthRouter } from './routes/auth.routes.js';

export interface AppConfig {
  db: AppDatabase;
  uploadsDir: string;
  frontendOrigin?: string;
  loginRateLimitMax?: number;
}

export function createApp(config: AppConfig) {
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'same-site' },
    })
  );
  app.use(
    cors({
      origin: config.frontendOrigin ?? 'http://localhost:5173',
      credentials: true,
    })
  );
  app.use(express.json({ limit: '50kb' }));
  app.use(cookieParser());

  app.use('/api/auth', createAuthRouter(config.db, { loginRateLimitMax: config.loginRateLimitMax }));

  return app;
}
