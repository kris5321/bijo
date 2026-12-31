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

describe('GET /api/files/:id/download i DELETE /api/files/:id (Path Traversal + IDOR)', () => {
  let db: AppDatabase;
  let uploadsDir: string;

  beforeEach(() => {
    db = createDatabase(':memory:');
    uploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bijo-dl-'));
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

  it('pozwala właścicielowi pobrać plik z nagłówkiem Content-Disposition: attachment i go usunąć', async () => {
    const app = createApp({ db, uploadsDir });
    const userA = await loginAs(app, 'a@gmail.com');

    const uploadRes = await userA.post('/api/files').attach('file', VALID_PNG, 'wakacje.png');
    const fileId = uploadRes.body.file.id as string;

    const dlRes = await userA.get(`/api/files/${fileId}/download`);
    expect(dlRes.status).toBe(200);
    expect(dlRes.headers['content-disposition']).toContain('attachment');
    expect(dlRes.headers['content-disposition']).toContain('wakacje.png');
    expect(dlRes.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.from(dlRes.body).equals(VALID_PNG)).toBe(true);

    const delRes = await userA.delete(`/api/files/${fileId}`);
    expect(delRes.status).toBe(200);
    expect(fs.readdirSync(uploadsDir)).toHaveLength(0);
    expect(db.findFileById(fileId)).toBeUndefined();
  });

  it('blokuje atak Path Traversal w żądaniu pobrania (..%2F..%2F.env)', async () => {
    const app = createApp({ db, uploadsDir });
    const userA = await loginAs(app, 'a@gmail.com');

    const res1 = await userA.get('/api/files/..%2F..%2F.env/download');
    expect([400, 404]).toContain(res1.status);

    const res2 = await userA.get('/api/files/../../.env/download');
    expect([400, 404]).toContain(res2.status);
  });

  it('blokuje atak IDOR — użytkownik B nie może pobrać ani usunąć pliku użytkownika A', async () => {
    const app = createApp({ db, uploadsDir });
    const userA = await loginAs(app, 'a@gmail.com');
    const userB = await loginAs(app, 'b@gmail.com');

    const uploadRes = await userA.post('/api/files').attach('file', VALID_PNG, 'poufne.png');
    const fileId = uploadRes.body.file.id as string;

    const idorDownload = await userB.get(`/api/files/${fileId}/download`);
    expect([403, 404]).toContain(idorDownload.status);

    const idorDelete = await userB.delete(`/api/files/${fileId}`);
    expect([403, 404]).toContain(idorDelete.status);

    expect(db.findFileById(fileId)).toBeDefined();
    expect(fs.readdirSync(uploadsDir)).toHaveLength(1);
  });
});
