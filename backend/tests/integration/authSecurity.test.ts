import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import express from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { createDatabase, type AppDatabase } from '../../src/db/database.js';
import { createApp } from '../../src/app.js';
import { createAuthMiddleware } from '../../src/middleware/authMiddleware.js';
import { signAuthToken } from '../../src/security/tokenService.js';

describe('Auth middleware i ochrona przed brute-force (rate limit)', () => {
  let db: AppDatabase;

  beforeEach(() => {
    db = createDatabase(':memory:');
  });

  afterEach(() => {
    db.close();
  });

  it('requireAuth odrzuca brak ciasteczka lub fałszywy token (401) i przepuszcza zalogowanego (200)', async () => {
    db.createUser({ id: 'u-1', email: 'jan@gmail.com', passwordHash: 'hash' });

    const testApp = express();
    testApp.use(cookieParser());
    testApp.get('/protected', createAuthMiddleware(db), (req, res) => {
      res.json({ user: req.user });
    });

    const noCookie = await request(testApp).get('/protected');
    expect(noCookie.status).toBe(401);

    const badCookie = await request(testApp)
      .get('/protected')
      .set('Cookie', ['auth_token=falszywy.token.jwt']);
    expect(badCookie.status).toBe(401);

    const validToken = signAuthToken({ userId: 'u-1', email: 'jan@gmail.com' });
    const okRes = await request(testApp)
      .get('/protected')
      .set('Cookie', [`auth_token=${validToken}`]);
    expect(okRes.status).toBe(200);
    expect(okRes.body.user.id).toBe('u-1');
  });

  it('blokuje atak brute-force na POST /api/auth/login kodem 429 po przekroczeniu limitu prób', async () => {
    const app = createApp({
      db,
      uploadsDir: '/tmp/bijo-test-uploads',
      loginRateLimitMax: 3,
    });

    for (let i = 0; i < 3; i += 1) {
      const attempt = await request(app)
        .post('/api/auth/login')
        .send({ email: 'jan@gmail.com', password: 'ZleHaslo1!' });
      expect(attempt.status).toBe(401);
    }

    const blocked = await request(app)
      .post('/api/auth/login')
      .send({ email: 'jan@gmail.com', password: 'ZleHaslo1!' });
    expect(blocked.status).toBe(429);
  });
});
