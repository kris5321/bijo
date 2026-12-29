import mammoth from 'mammoth';
import { sanitizeHtmlPreview } from '../security/sanitizer.js';

const MAX_HTML_PREVIEW_LENGTH = 200_000;

export async function parseWordBuffer(buffer: Buffer): Promise<string> {
  const result = await mammoth.convertToHtml({ buffer });
  const safeHtml = sanitizeHtmlPreview(result.value);
  return safeHtml.slice(0, MAX_HTML_PREVIEW_LENGTH);
}
