import mammoth from 'mammoth';
import { sanitizeHtmlPreview } from '../security/sanitizer.js';

export async function parseWordBuffer(buffer: Buffer): Promise<string> {
  const result = await mammoth.convertToHtml({ buffer });
  return sanitizeHtmlPreview(result.value);
}
