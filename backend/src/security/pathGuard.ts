import path from 'node:path';

const SAFE_STORED_NAME_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[a-z0-9]{2,5}$/i;

export function resolveSafeFilePath(uploadsDir: string, storedName: string): string {
  if (!storedName || storedName.includes('\0') || !SAFE_STORED_NAME_PATTERN.test(storedName)) {
    throw new Error('Nieprawidłowa nazwa pliku na dysku');
  }

  const baseDir = path.resolve(uploadsDir);
  const resolved = path.resolve(baseDir, storedName);

  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Wykryto próbę wyjścia poza katalog uploads (Path Traversal)');
  }

  return resolved;
}

export function sanitizeDownloadFilename(originalName: string): string {
  const cleaned = originalName
    .replace(/[\r\n\0]/g, '')
    .replace(/[/\\]/g, '_')
    .replace(/"/g, '')
    .trim();

  return cleaned || 'plik';
}
