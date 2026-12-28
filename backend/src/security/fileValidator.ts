import { fileTypeFromBuffer } from 'file-type';

export interface FileValidationResult {
  valid: boolean;
  mimeType?: string;
  extension?: string;
  error?: string;
}

const ALLOWED_BINARY_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
]);

export async function validateFileBuffer(
  buffer: Buffer,
  _originalName: string
): Promise<FileValidationResult> {
  if (!buffer || buffer.length === 0) {
    return { valid: false, error: 'Plik jest pusty' };
  }

  const detected = await fileTypeFromBuffer(buffer);
  if (!detected || !ALLOWED_BINARY_MIMES.has(detected.mime)) {
    return { valid: false, error: 'Niedozwolony typ pliku (niezgodne magic bytes)' };
  }

  return {
    valid: true,
    mimeType: detected.mime,
    extension: detected.ext,
  };
}
