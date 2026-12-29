import crypto from 'node:crypto';
import { Router } from 'express';
import type { AppDatabase } from '../db/database.js';
import { validateEmail, validatePassword } from '../security/authValidator.js';
import { hashPassword } from '../security/passwordService.js';

export function createAuthRouter(db: AppDatabase): Router {
  const router = Router();

  router.post('/register', async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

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

    res.status(201).json({
      user: {
        id: user.id,
        email: user.email,
        createdAt: user.createdAt,
      },
    });
  });

  return router;
}
