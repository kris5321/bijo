import express, { type NextFunction, type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import type { AppDatabase } from './db/database.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { createFilesRouter } from './routes/files.routes.js';

export interface AppConfig {
  db: AppDatabase;
  uploadsDir: string;
  frontendOrigin?: string;
  loginRateLimitMax?: number;
  maxFileSizeBytes?: number;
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
  app.use(
    '/api/files',
    createFilesRouter(config.db, {
      uploadsDir: config.uploadsDir,
      maxFileSizeBytes: config.maxFileSizeBytes,
    })
  );

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (typeof err === 'object' && err !== null && 'code' in err && err.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ error: 'Plik przekracza maksymalny dozwolony rozmiar (10 MB)' });
      return;
    }
    res.status(500).json({ error: 'Wewnętrzny błąd serwera' });
  });

  return app;
}
