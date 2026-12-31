import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import type { AppDatabase, FileRecord } from '../db/database.js';
import { isValidCategory, validateFileBuffer, type FileCategory } from '../security/fileValidator.js';
import { isValidUuid, resolveSafeFilePath, sanitizeDownloadFilename } from '../security/pathGuard.js';
import { parseSpreadsheetBuffer, type ParsedSheet } from '../parsers/excelParser.js';
import { parseWordBuffer } from '../parsers/wordParser.js';

export interface PublicFile {
  id: string;
  originalName: string;
  mimeType: string;
  category: FileRecord['category'];
  size: number;
  createdAt: string;
}

export function toPublicFile(file: FileRecord): PublicFile {
  return {
    id: file.id,
    originalName: file.originalName,
    mimeType: file.mimeType,
    category: file.category,
    size: file.size,
    createdAt: file.createdAt,
  };
}

export class FileValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FileValidationError';
  }
}

export class FileNotFoundError extends Error {
  constructor(message = 'Nie znaleziono pliku') {
    super(message);
    this.name = 'FileNotFoundError';
  }
}

export async function saveUploadedFile(
  db: AppDatabase,
  uploadsDir: string,
  userId: string,
  file: { buffer: Buffer; originalname: string; size: number }
): Promise<PublicFile> {
  const validation = await validateFileBuffer(file.buffer, file.originalname);
  if (!validation.valid || !validation.mimeType || !validation.extension || !validation.category) {
    throw new FileValidationError(validation.error ?? 'Niedozwolony plik');
  }

  const id = crypto.randomUUID();
  const storedName = `${id}.${validation.extension}`;
  const safePath = resolveSafeFilePath(uploadsDir, storedName);

  await fs.mkdir(uploadsDir, { recursive: true });
  await fs.writeFile(safePath, file.buffer);

  try {
    const record = db.createFile({
      id,
      userId,
      originalName: sanitizeDownloadFilename(file.originalname),
      storedName,
      mimeType: validation.mimeType,
      category: validation.category,
      size: file.size,
    });
    return toPublicFile(record);
  } catch (err) {
    await fs.rm(safePath, { force: true });
    throw err;
  }
}

export function listUserFiles(
  db: AppDatabase,
  userId: string,
  rawCategory?: string
): PublicFile[] {
  const trimmed = rawCategory?.trim() ?? '';
  let category: FileCategory | undefined;
  if (trimmed && trimmed !== 'all') {
    if (!isValidCategory(trimmed)) {
      throw new FileValidationError('Nieprawidłowa kategoria plików');
    }
    category = trimmed;
  }
  return db.listFilesByUser(userId, category).map(toPublicFile);
}

export function getOwnedFileWithPath(
  db: AppDatabase,
  uploadsDir: string,
  fileId: string,
  userId: string
): { record: FileRecord; filePath: string } {
  if (!isValidUuid(fileId)) {
    throw new FileValidationError('Nieprawidłowy identyfikator pliku');
  }
  const record = db.findFileByIdForUser(fileId, userId);
  if (!record) {
    throw new FileNotFoundError();
  }
  const filePath = resolveSafeFilePath(uploadsDir, record.storedName);
  return { record, filePath };
}

export async function deleteOwnedFile(
  db: AppDatabase,
  uploadsDir: string,
  fileId: string,
  userId: string
): Promise<void> {
  const { record, filePath } = getOwnedFileWithPath(db, uploadsDir, fileId, userId);
  await fs.rm(filePath, { force: true });
  db.deleteFile(record.id);
}

export type FilePreviewResult =
  | { kind: 'binary'; mimeType: string; buffer: Buffer; originalName: string }
  | { kind: 'spreadsheet'; sheets: ParsedSheet[] }
  | { kind: 'document'; html: string };

export async function buildFilePreview(
  db: AppDatabase,
  uploadsDir: string,
  fileId: string,
  userId: string
): Promise<FilePreviewResult> {
  const { record, filePath } = getOwnedFileWithPath(db, uploadsDir, fileId, userId);
  const buffer = await fs.readFile(filePath);

  if (record.category === 'images' || record.category === 'pdf') {
    return {
      kind: 'binary',
      mimeType: record.mimeType,
      buffer,
      originalName: record.originalName,
    };
  }

  if (record.category === 'spreadsheets') {
    const ext = record.storedName.endsWith('.csv') ? 'csv' : 'xlsx';
    const parsed = await parseSpreadsheetBuffer(buffer, ext);
    return { kind: 'spreadsheet', sheets: parsed.sheets };
  }

  const html = await parseWordBuffer(buffer);
  return { kind: 'document', html };
}
