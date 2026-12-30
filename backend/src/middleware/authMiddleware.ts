import type { RequestHandler } from 'express';
import type { AppDatabase } from '../db/database.js';
import { AUTH_COOKIE_NAME, toPublicUser, type PublicUser } from '../routes/auth.routes.js';
import { verifyAuthToken } from '../security/tokenService.js';

declare global {
  namespace Express {
    interface Request {
      user?: PublicUser;
    }
  }
}

export function createAuthMiddleware(db: AppDatabase): RequestHandler {
  return (req, res, next) => {
    const token = req.cookies?.[AUTH_COOKIE_NAME];
    if (typeof token !== 'string' || !token) {
      res.status(401).json({ error: 'Wymagane logowanie' });
      return;
    }

    try {
      const payload = verifyAuthToken(token);
      const user = db.findUserById(payload.userId);
      if (!user) {
        res.status(401).json({ error: 'Wymagane logowanie' });
        return;
      }
      req.user = toPublicUser(user);
      next();
    } catch {
      res.status(401).json({ error: 'Nieprawidłowa lub wygasła sesja' });
    }
  };
}
