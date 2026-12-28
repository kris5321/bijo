import path from 'node:path';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SAFE_STORED_NAME_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]{2,5}$/i;

const MAX_DOWNLOAD_FILENAME_LENGTH = 200;

export function isValidUuid(value: string): boolean {
  return UUID_PATTERN.test(value);
}

export function resolveSafeFilePath(uploadsDir: string, storedName: string): string {
  if (!storedName || storedName.includes('\0') || !SAFE_STORED_NAME_PATTERN.test(storedName)) {
    throw new Error('Nieprawidłowa nazwa pliku na dysku');
  }

  const baseDir = path.resolve(uploadsDir);
  const resolved = path.resolve(baseDir, storedName);
  const relative = path.relative(baseDir, resolved);

  if (
    !resolved.startsWith(baseDir + path.sep) ||
    relative.startsWith('..') ||
    path.isAbsolute(relative)
  ) {
    throw new Error('Wykryto próbę wyjścia poza katalog uploads (Path Traversal)');
  }

  return resolved;
}

export function sanitizeDownloadFilename(originalName: string): string {
  const cleaned = originalName
    .replace(/[\x00-\x1f\x7f]/g, '')
    .replace(/[/\\]/g, '_')
    .replace(/"/g, '')
    .trim()
    .slice(0, MAX_DOWNLOAD_FILENAME_LENGTH);

  return cleaned || 'plik';
}
