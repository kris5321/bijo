import { fileTypeFromBuffer } from 'file-type';

export const ALLOWED_CATEGORIES = ['images', 'documents', 'spreadsheets', 'pdf'] as const;
export type FileCategory = (typeof ALLOWED_CATEGORIES)[number];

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

const MARKUP_PREFIX_PATTERN = /^\s*<(?:svg|html|script|\?xml)/i;

export function isValidCategory(value: string): value is FileCategory {
  return (ALLOWED_CATEGORIES as readonly string[]).includes(value);
}

function validateBasicInput(buffer: Buffer, originalName: string): FileValidationResult | null {
  if (!originalName || !originalName.trim()) {
    return { valid: false, error: 'Nazwa pliku jest wymagana' };
  }
  if (!buffer || buffer.length === 0) {
    return { valid: false, error: 'Plik jest pusty' };
  }
  if (buffer.length > MAX_FILE_SIZE_BYTES) {
    return { valid: false, error: 'Plik przekracza maksymalny dozwolony rozmiar (10 MB)' };
  }
  return null;
}

function isSafeCsvBuffer(buffer: Buffer): boolean {
  if (buffer.includes(0x00)) {
    return false;
  }
  const text = buffer.toString('utf-8').trim();
  return text.length > 0 && !MARKUP_PREFIX_PATTERN.test(text);
}

export async function validateFileBuffer(
  buffer: Buffer,
  originalName: string
): Promise<FileValidationResult> {
  const basicError = validateBasicInput(buffer, originalName);
  if (basicError) {
    return basicError;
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
