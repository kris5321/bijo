import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createDatabase, type AppDatabase } from '../../src/db/database.js';
import { createApp } from '../../src/app.js';

const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);
const VALID_CSV = Buffer.from('a,b\n1,2\n', 'utf-8');

describe('GET /api/files - lista właściciela, filtrowanie i nagłówki bezpieczeństwa', () => {
  let db: AppDatabase;
  let uploadsDir: string;

  beforeEach(() => {
    db = createDatabase(':memory:');
    uploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bijo-list-'));
  });

  afterEach(() => {
    db.close();
    fs.rmSync(uploadsDir, { recursive: true, force: true });
  });

  async function loginAs(app: ReturnType<typeof createApp>, email: string) {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send({ email, password: 'Bezpieczne1!' });
    await agent.post('/api/auth/login').send({ email, password: 'Bezpieczne1!' });
    return agent;
  }

  it('zwraca tylko pliki zalogowanego użytkownika, filtruje po kategorii i zawiera nagłówki helmet', async () => {
    const app = createApp({ db, uploadsDir });
    const userA = await loginAs(app, 'a@gmail.com');
    const userB = await loginAs(app, 'b@gmail.com');

    await userA.post('/api/files').attach('file', VALID_PNG, 'kot.png');
    await userA.post('/api/files').attach('file', VALID_CSV, 'dane.csv');
    await userB.post('/api/files').attach('file', VALID_PNG, 'tajne-b.png');

    const allA = await userA.get('/api/files');
    expect(allA.status).toBe(200);
    expect(allA.body.files).toHaveLength(2);
    expect(allA.headers['content-security-policy']).toBeDefined();
    expect(allA.headers['x-content-type-options']).toBe('nosniff');

    const imagesA = await userA.get('/api/files?category=images');
    expect(imagesA.status).toBe(200);
    expect(imagesA.body.files).toHaveLength(1);
    expect(imagesA.body.files[0].originalName).toBe('kot.png');

    const allB = await userB.get('/api/files');
    expect(allB.status).toBe(200);
    expect(allB.body.files).toHaveLength(1);
    expect(allB.body.files[0].originalName).toBe('tajne-b.png');
  });

  it('odrzuca nieprawidłową kategorię w parametrze ?category= kodem 400', async () => {
    const app = createApp({ db, uploadsDir });
    const userA = await loginAs(app, 'a@gmail.com');

    const res = await userA.get('/api/files?category=nieznana');
    expect(res.status).toBe(400);
  });
});
