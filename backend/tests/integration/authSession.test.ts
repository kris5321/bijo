import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createDatabase, type AppDatabase } from '../../src/db/database.js';
import { createApp } from '../../src/app.js';

describe('Auth Session - login, logout, /me', () => {
  let db: AppDatabase;

  beforeEach(() => {
    db = createDatabase(':memory:');
  });

  afterEach(() => {
    db.close();
  });

  it('loguje użytkownika, ustawia ciasteczko HttpOnly + SameSite i zwraca dane w /api/auth/me', async () => {
    const app = createApp({ db, uploadsDir: '/tmp/bijo-test-uploads' });
    const agent = request.agent(app);

    await agent
      .post('/api/auth/register')
      .send({ email: 'jan.kowalski@gmail.com', password: 'Bezpieczne1!' });

    const loginRes = await agent
      .post('/api/auth/login')
      .send({ email: 'jan.kowalski@gmail.com', password: 'Bezpieczne1!' });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.email).toBe('jan.kowalski@gmail.com');

    const setCookie = loginRes.headers['set-cookie'] as unknown as string[];
    expect(setCookie).toBeDefined();
    expect(setCookie[0]).toContain('HttpOnly');
    expect(setCookie[0]).toContain('SameSite=Strict');

    const meRes = await agent.get('/api/auth/me');
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe('jan.kowalski@gmail.com');
  });

  it('zwraca identyczny komunikat 401 dla błędnego hasła i nieistniejącego konta (brak enumeracji)', async () => {
    const app = createApp({ db, uploadsDir: '/tmp/bijo-test-uploads' });

    await request(app)
      .post('/api/auth/register')
      .send({ email: 'jan.kowalski@gmail.com', password: 'Bezpieczne1!' });

    const wrongPass = await request(app)
      .post('/api/auth/login')
      .send({ email: 'jan.kowalski@gmail.com', password: 'ZleHaslo1!' });

    const unknownUser = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nieistnieje@gmail.com', password: 'ZleHaslo1!' });

    expect(wrongPass.status).toBe(401);
    expect(unknownUser.status).toBe(401);
    expect(wrongPass.body.error).toBe(unknownUser.body.error);
  });

  it('wylogowuje użytkownika i czyści ciasteczko sesyjne', async () => {
    const app = createApp({ db, uploadsDir: '/tmp/bijo-test-uploads' });
    const agent = request.agent(app);

    await agent
      .post('/api/auth/register')
      .send({ email: 'jan.kowalski@gmail.com', password: 'Bezpieczne1!' });
    await agent
      .post('/api/auth/login')
      .send({ email: 'jan.kowalski@gmail.com', password: 'Bezpieczne1!' });

    const logoutRes = await agent.post('/api/auth/logout');
    expect(logoutRes.status).toBe(200);

    const meAfterLogout = await agent.get('/api/auth/me');
    expect(meAfterLogout.status).toBe(401);
  });
});
