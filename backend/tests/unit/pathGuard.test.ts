import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { resolveSafeFilePath, sanitizeDownloadFilename } from '../../src/security/pathGuard.js';

const UPLOADS_DIR = path.resolve('/tmp/bijo-uploads');

describe('pathGuard - ochrona przed Path Traversal', () => {
  it('zwraca poprawną ścieżkę wewnątrz uploads/ dla poprawnej nazwy UUID z rozszerzeniem', () => {
    const validName = '550e8400-e29b-41d4-a716-446655440000.png';
    const resolved = resolveSafeFilePath(UPLOADS_DIR, validName);
    expect(resolved).toBe(path.join(UPLOADS_DIR, validName));
  });

  it('blokuje próby Path Traversal (../../.env, ..\\server.ts, ścieżki absolutne)', () => {
    expect(() => resolveSafeFilePath(UPLOADS_DIR, '../../.env')).toThrow();
    expect(() => resolveSafeFilePath(UPLOADS_DIR, '..\\..\\server.ts')).toThrow();
    expect(() => resolveSafeFilePath(UPLOADS_DIR, '../bijo-uploads-evil/secret.txt')).toThrow();
    expect(() => resolveSafeFilePath(UPLOADS_DIR, '/etc/passwd')).toThrow();
  });

  it('odrzuca nazwy niebędące losowym UUID lub zawierające bajt zerowy', () => {
    expect(() => resolveSafeFilePath(UPLOADS_DIR, 'raport.pdf')).toThrow();
    expect(() =>
      resolveSafeFilePath(UPLOADS_DIR, '550e8400-e29b-41d4-a716-446655440000.png\0.jpg')
    ).toThrow();
  });

  it('oczyszcza oryginalną nazwę pliku dla nagłówka Content-Disposition', () => {
    expect(sanitizeDownloadFilename('raport 2026.xlsx')).toBe('raport 2026.xlsx');
    expect(sanitizeDownloadFilename('../../evil\r\nSet-Cookie: a=b.pdf')).not.toContain('\r');
    expect(sanitizeDownloadFilename('../../evil\r\nSet-Cookie: a=b.pdf')).not.toContain('\n');
    expect(sanitizeDownloadFilename('../../evil/secret.pdf')).not.toContain('/');
    expect(sanitizeDownloadFilename('..\\evil\\secret.pdf')).not.toContain('\\');
  });
});
