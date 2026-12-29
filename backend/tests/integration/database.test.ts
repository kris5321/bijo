import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createDatabase, type AppDatabase } from '../../src/db/database.js';

describe('SQLite database - users i files', () => {
  let db: AppDatabase;

  beforeEach(() => {
    db = createDatabase(':memory:');
  });

  afterEach(() => {
    db.close();
  });

  it('tworzy użytkownika i odczytuje go po emailu oraz ID', () => {
    const user = db.createUser({
      id: 'user-1',
      email: 'jan.kowalski@gmail.com',
      passwordHash: '$2a$10$hashedpassword',
    });

    expect(user.id).toBe('user-1');
    expect(db.findUserByEmail('jan.kowalski@gmail.com')?.passwordHash).toBe('$2a$10$hashedpassword');
    expect(db.findUserById('user-1')?.email).toBe('jan.kowalski@gmail.com');
  });

  it('zapisuje pliki przypisane do właściciela, filtruje po kategorii i usuwa rekord', () => {
    db.createUser({ id: 'user-1', email: 'a@gmail.com', passwordHash: 'hash1' });
    db.createUser({ id: 'user-2', email: 'b@gmail.com', passwordHash: 'hash2' });

    db.createFile({
      id: '11111111-1111-1111-1111-111111111111',
      userId: 'user-1',
      originalName: 'fotka.png',
      storedName: '11111111-1111-1111-1111-111111111111.png',
      mimeType: 'image/png',
      category: 'images',
      size: 1024,
    });
    db.createFile({
      id: '22222222-2222-2222-2222-222222222222',
      userId: 'user-1',
      originalName: 'raport.xlsx',
      storedName: '22222222-2222-2222-2222-222222222222.xlsx',
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      category: 'spreadsheets',
      size: 2048,
    });
    db.createFile({
      id: '33333333-3333-3333-3333-333333333333',
      userId: 'user-2',
      originalName: 'tajne.pdf',
      storedName: '33333333-3333-3333-3333-333333333333.pdf',
      mimeType: 'application/pdf',
      category: 'pdf',
      size: 512,
    });

    expect(db.listFilesByUser('user-1')).toHaveLength(2);
    expect(db.listFilesByUser('user-1', 'images')).toHaveLength(1);
    expect(db.listFilesByUser('user-2')).toHaveLength(1);

    db.deleteFile('11111111-1111-1111-1111-111111111111');
    expect(db.findFileById('11111111-1111-1111-1111-111111111111')).toBeUndefined();
  });

  it('jest odporna na SQL Injection w wyszukiwaniu emaila (zapytania parametryzowane)', () => {
    db.createUser({ id: 'user-1', email: 'admin@gmail.com', passwordHash: 'hash1' });

    const injected = db.findUserByEmail("' OR 1=1 --");
    expect(injected).toBeUndefined();
  });
});
