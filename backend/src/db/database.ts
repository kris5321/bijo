import { DatabaseSync } from 'node:sqlite';
import type { FileCategory } from '../security/fileValidator.js';

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  createdAt: string;
}

export interface FileRecord {
  id: string;
  userId: string;
  originalName: string;
  storedName: string;
  mimeType: string;
  category: FileCategory;
  size: number;
  createdAt: string;
}

export interface CreateUserInput {
  id: string;
  email: string;
  passwordHash: string;
}

export interface CreateFileInput {
  id: string;
  userId: string;
  originalName: string;
  storedName: string;
  mimeType: string;
  category: FileCategory;
  size: number;
}

export interface AppDatabase {
  createUser(input: CreateUserInput): UserRecord;
  findUserByEmail(email: string): UserRecord | undefined;
  findUserById(id: string): UserRecord | undefined;
  createFile(input: CreateFileInput): FileRecord;
  listFilesByUser(userId: string, category?: FileCategory): FileRecord[];
  findFileById(id: string): FileRecord | undefined;
  findFileByIdForUser(id: string, userId: string): FileRecord | undefined;
  deleteFile(id: string): void;
  close(): void;
}

const USER_COLUMNS = 'id, email, password_hash, created_at';
const FILE_COLUMNS = 'id, user_id, original_name, stored_name, mime_type, category, size, created_at';

function mapUser(row: Record<string, unknown> | undefined): UserRecord | undefined {
  if (!row) return undefined;
  return {
    id: String(row.id),
    email: String(row.email),
    passwordHash: String(row.password_hash),
    createdAt: String(row.created_at),
  };
}

function mapFile(row: Record<string, unknown> | undefined): FileRecord | undefined {
  if (!row) return undefined;
  return {
    id: String(row.id),
    userId: String(row.user_id),
    originalName: String(row.original_name),
    storedName: String(row.stored_name),
    mimeType: String(row.mime_type),
    category: String(row.category) as FileCategory,
    size: Number(row.size),
    createdAt: String(row.created_at),
  };
}

export function createDatabase(dbPath: string): AppDatabase {
  const sqlite = new DatabaseSync(dbPath);
  sqlite.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS files (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      original_name TEXT NOT NULL,
      stored_name TEXT NOT NULL UNIQUE,
      mime_type TEXT NOT NULL,
      category TEXT NOT NULL,
      size INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_files_user_category ON files(user_id, category);
  `);

  return {
    createUser(input) {
      const createdAt = new Date().toISOString();
      const email = input.email.trim().toLowerCase();
      sqlite
        .prepare(`INSERT INTO users (${USER_COLUMNS}) VALUES (?, ?, ?, ?)`)
        .run(input.id, email, input.passwordHash, createdAt);
      return { id: input.id, email, passwordHash: input.passwordHash, createdAt };
    },

    findUserByEmail(email) {
      const row = sqlite
        .prepare(`SELECT ${USER_COLUMNS} FROM users WHERE email = ?`)
        .get(email.trim().toLowerCase()) as Record<string, unknown> | undefined;
      return mapUser(row);
    },

    findUserById(id) {
      const row = sqlite
        .prepare(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?`)
        .get(id) as Record<string, unknown> | undefined;
      return mapUser(row);
    },

    createFile(input) {
      const createdAt = new Date().toISOString();
      sqlite
        .prepare(`INSERT INTO files (${FILE_COLUMNS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(
          input.id,
          input.userId,
          input.originalName,
          input.storedName,
          input.mimeType,
          input.category,
          input.size,
          createdAt
        );
      return { ...input, createdAt };
    },

    listFilesByUser(userId, category) {
      const rows = category
        ? (sqlite
            .prepare(
              `SELECT ${FILE_COLUMNS} FROM files WHERE user_id = ? AND category = ? ORDER BY created_at DESC`
            )
            .all(userId, category) as Record<string, unknown>[])
        : (sqlite
            .prepare(`SELECT ${FILE_COLUMNS} FROM files WHERE user_id = ? ORDER BY created_at DESC`)
            .all(userId) as Record<string, unknown>[]);
      return rows.map((row) => mapFile(row)!);
    },

    findFileById(id) {
      const row = sqlite
        .prepare(`SELECT ${FILE_COLUMNS} FROM files WHERE id = ?`)
        .get(id) as Record<string, unknown> | undefined;
      return mapFile(row);
    },

    findFileByIdForUser(id, userId) {
      const row = sqlite
        .prepare(`SELECT ${FILE_COLUMNS} FROM files WHERE id = ? AND user_id = ?`)
        .get(id, userId) as Record<string, unknown> | undefined;
      return mapFile(row);
    },

    deleteFile(id) {
      sqlite.prepare('DELETE FROM files WHERE id = ?').run(id);
    },

    close() {
      sqlite.close();
    },
  };
}
