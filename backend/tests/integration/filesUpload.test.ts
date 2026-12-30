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
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89,
]);

const FAKE_JPG_HTML = Buffer.from('<html><script>alert(1)</script></html>', 'utf-8');

describe('POST /api/files - bezpieczny upload', () => {
  let db: AppDatabase;
  let uploadsDir: string;

  beforeEach(() => {
    db = createDatabase(':memory:');
    uploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bijo-uploads-'));
  });

  afterEach(() => {
    db.close();
    fs.rmSync(uploadsDir, { recursive: true, force: true });
  });

  async function registerAndLogin(app: ReturnType<typeof createApp>, email = 'jan@gmail.com') {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send({ email, password: 'Bezpieczne1!' });
    await agent.post('/api/auth/login').send({ email, password: 'Bezpieczne1!' });
    return agent;
  }

  it('odrzuca upload niezalogowanego użytkownika kodem 401', async () => {
    const app = createApp({ db, uploadsDir });
    const res = await request(app)
      .post('/api/files')
      .attach('file', VALID_PNG, 'fotka.png');

    expect(res.status).toBe(401);
  });

  it('zapisuje poprawny plik PNG pod losowym UUID na dysku i przypisuje do użytkownika', async () => {
    const app = createApp({ db, uploadsDir });
    const agent = await registerAndLogin(app);

    const res = await agent
      .post('/api/files')
      .attach('file', VALID_PNG, 'moje-zdjecie.png');

    expect(res.status).toBe(201);
    expect(res.body.file.originalName).toBe('moje-zdjecie.png');
    expect(res.body.file.category).toBe('images');
    expect(res.body.file.storedName).toBeUndefined();

    const diskFiles = fs.readdirSync(uploadsDir);
    expect(diskFiles).toHaveLength(1);
    expect(diskFiles[0]).not.toBe('moje-zdjecie.png');
    expect(diskFiles[0]).toMatch(/\.png$/);
  });

  it('odrzuca fałszywy plik .jpg (z kodem HTML) kodem 400 i nie zapisuje go na dysku', async () => {
    const app = createApp({ db, uploadsDir });
    const agent = await registerAndLogin(app);

    const res = await agent
      .post('/api/files')
      .attach('file', FAKE_JPG_HTML, 'faktura.jpg');

    expect(res.status).toBe(400);
    expect(fs.readdirSync(uploadsDir)).toHaveLength(0);
  });

  it('zwraca 413 gdy plik przekracza limit rozmiaru w multer', async () => {
    const app = createApp({ db, uploadsDir, maxFileSizeBytes: 100 });
    const agent = await registerAndLogin(app);

    const bigBuffer = Buffer.concat([VALID_PNG, Buffer.alloc(200)]);
    const res = await agent
      .post('/api/files')
      .attach('file', bigBuffer, 'duzy.png');

    expect(res.status).toBe(413);
    expect(fs.readdirSync(uploadsDir)).toHaveLength(0);
  });
});
