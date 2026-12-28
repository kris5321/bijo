import { fileTypeFromBuffer } from 'file-type';

export type FileCategory = 'images' | 'documents' | 'spreadsheets' | 'pdf';

export interface FileValidationResult {
  valid: boolean;
  mimeType?: string;
  extension?: string;
  category?: FileCategory;
  error?: string;
}

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_BINARY_TYPES: Record<string, { ext: string; category: FileCategory }> = {
  'image/png': { ext: 'png', category: 'images' },
  'image/jpeg': { ext: 'jpg', category: 'images' },
  'image/webp': { ext: 'webp', category: 'images' },
  'application/pdf': { ext: 'pdf', category: 'pdf' },
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
    ext: 'docx',
    category: 'documents',
  },
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': {
    ext: 'xlsx',
    category: 'spreadsheets',
  },
};

function isSafeCsvBuffer(buffer: Buffer): boolean {
  if (buffer.includes(0x00)) {
    return false;
  }
  const text = buffer.toString('utf-8').trim();
  if (!text) {
    return false;
  }
  if (/^\s*<(?:svg|html|script|\?xml)/i.test(text)) {
    return false;
  }
  return true;
}

export async function validateFileBuffer(
  buffer: Buffer,
  originalName: string
): Promise<FileValidationResult> {
  if (!originalName || !originalName.trim()) {
    return { valid: false, error: 'Nazwa pliku jest wymagana' };
  }
  if (!buffer || buffer.length === 0) {
    return { valid: false, error: 'Plik jest pusty' };
  }
  if (buffer.length > MAX_FILE_SIZE_BYTES) {
    return { valid: false, error: 'Plik przekracza maksymalny dozwolony rozmiar (10 MB)' };
  }

  const detected = await fileTypeFromBuffer(buffer);
  if (detected) {
    const matched = ALLOWED_BINARY_TYPES[detected.mime];
    if (!matched) {
      return { valid: false, error: 'Niedozwolony typ pliku (niezgodne magic bytes)' };
    }
    return {
      valid: true,
      mimeType: detected.mime,
      extension: matched.ext,
      category: matched.category,
    };
  }

  if (originalName.toLowerCase().endsWith('.csv') && isSafeCsvBuffer(buffer)) {
    return {
      valid: true,
      mimeType: 'text/csv',
      extension: 'csv',
      category: 'spreadsheets',
    };
  }

  return { valid: false, error: 'Niedozwolony typ pliku (niezgodne magic bytes)' };
}
