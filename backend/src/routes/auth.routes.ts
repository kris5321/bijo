import crypto from 'node:crypto';
import { Router } from 'express';
import type { AppDatabase, UserRecord } from '../db/database.js';
import { validateEmail, validatePassword } from '../security/authValidator.js';
import { hashPassword } from '../security/passwordService.js';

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

function parseCredentials(body: unknown): { email: string; password: string } {
  const data = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
  return {
    email: typeof data.email === 'string' ? data.email.trim().toLowerCase() : '',
    password: typeof data.password === 'string' ? data.password : '',
  };
}

export function createAuthRouter(db: AppDatabase): Router {
  const router = Router();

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

  return router;
}
