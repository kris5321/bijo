import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createDatabase, type AppDatabase } from '../../src/db/database.js';
import { createApp } from '../../src/app.js';

describe('POST /api/auth/register', () => {
  let db: AppDatabase;

  beforeEach(() => {
    db = createDatabase(':memory:');
  });

  afterEach(() => {
    db.close();
  });

  it('rejestruje użytkownika, zapisuje hash hasła w bazie i nie zwraca hasha w odpowiedzi', async () => {
    const app = createApp({ db, uploadsDir: '/tmp/bijo-test-uploads' });

    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'jan.kowalski@gmail.com', password: 'Bezpieczne1!' });

    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe('jan.kowalski@gmail.com');
    expect(res.body.user.id).toBeTruthy();
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.user.password).toBeUndefined();

    const saved = db.findUserByEmail('jan.kowalski@gmail.com');
    expect(saved).toBeDefined();
    expect(saved?.passwordHash).not.toBe('Bezpieczne1!');
  });

  it('zwraca 409 przy próbie rejestracji na zajęty adres email', async () => {
    const app = createApp({ db, uploadsDir: '/tmp/bijo-test-uploads' });

    await request(app)
      .post('/api/auth/register')
      .send({ email: 'jan.kowalski@gmail.com', password: 'Bezpieczne1!' });

    const duplicate = await request(app)
      .post('/api/auth/register')
      .send({ email: 'jan.kowalski@gmail.com', password: 'InneHaslo2!' });

    expect(duplicate.status).toBe(409);
  });

  it('zwraca 400 dla błędnego emaila lub słabego hasła', async () => {
    const app = createApp({ db, uploadsDir: '/tmp/bijo-test-uploads' });

    const badEmail = await request(app)
      .post('/api/auth/register')
      .send({ email: 'zly-email', password: 'Bezpieczne1!' });
    expect(badEmail.status).toBe(400);

    const weakPass = await request(app)
      .post('/api/auth/register')
      .send({ email: 'anna@gmail.com', password: '123' });
    expect(weakPass.status).toBe(400);
  });
});
