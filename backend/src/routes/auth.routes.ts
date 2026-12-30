import crypto from 'node:crypto';
import { Router, type CookieOptions, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import type { AppDatabase, UserRecord } from '../db/database.js';
import { validateEmail, validatePassword } from '../security/authValidator.js';
import { hashPassword, verifyPassword } from '../security/passwordService.js';
import { signAuthToken, verifyAuthToken } from '../security/tokenService.js';

export const AUTH_COOKIE_NAME = 'auth_token';

const INVALID_CREDENTIALS_ERROR = 'Nieprawidłowy email lub hasło';
const DUMMY_BCRYPT_HASH = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

export interface PublicUser {
  id: string;
  email: string;
  createdAt: string;
}

export function toPublicUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    email: user.email,
    createdAt: user.createdAt,
  };
}

function getAuthCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 60 * 60 * 1000,
    path: '/',
  };
}

function setAuthCookie(res: Response, token: string): void {
  res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());
}

function clearAuthCookie(res: Response): void {
  const { maxAge: _maxAge, ...clearOptions } = getAuthCookieOptions();
  res.clearCookie(AUTH_COOKIE_NAME, clearOptions);
}

function parseCredentials(body: unknown): { email: string; password: string } {
  const data = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
  return {
    email: typeof data.email === 'string' ? data.email.trim().toLowerCase() : '',
    password: typeof data.password === 'string' ? data.password : '',
  };
}

export interface AuthRouterOptions {
  loginRateLimitMax?: number;
}

export function createAuthRouter(db: AppDatabase, options?: AuthRouterOptions): Router {
  const router = Router();

  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: options?.loginRateLimitMax ?? 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Zbyt wiele prób logowania. Spróbuj ponownie później.' },
  });

  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  router.post('/register', async (req, res) => {
    const { email, password } = parseCredentials(req.body);

    const emailCheck = validateEmail(email);
    if (!emailCheck.valid) {
      res.status(400).json({ error: emailCheck.error });
      return;
    }

    const passwordCheck = validatePassword(password);
    if (!passwordCheck.valid) {
      res.status(400).json({ error: passwordCheck.error });
      return;
    }

    if (db.findUserByEmail(email)) {
      res.status(409).json({ error: 'Konto o tym adresie email już istnieje' });
      return;
    }

    const passwordHash = await hashPassword(password);
    const user = db.createUser({
      id: crypto.randomUUID(),
      email,
      passwordHash,
    });

    res.status(201).json({ user: toPublicUser(user) });
  });

  router.post('/login', loginLimiter, async (req, res) => {
    const { email, password } = parseCredentials(req.body);
    const user = email ? db.findUserByEmail(email) : undefined;
    const hashToCompare = user ? user.passwordHash : DUMMY_BCRYPT_HASH;
    const passwordMatches = await verifyPassword(password, hashToCompare);

    if (!user || !passwordMatches) {
      res.status(401).json({ error: INVALID_CREDENTIALS_ERROR });
      return;
    }

    const token = signAuthToken({ userId: user.id, email: user.email });
    setAuthCookie(res, token);
    res.status(200).json({ user: toPublicUser(user) });
  });

  router.post('/logout', (_req, res) => {
    clearAuthCookie(res);
    res.status(200).json({ ok: true });
  });

  router.get('/me', (req, res) => {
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
      res.status(200).json({ user: toPublicUser(user) });
    } catch {
      res.status(401).json({ error: 'Nieprawidłowa lub wygasła sesja' });
    }
  });

  return router;
}
