import { JSDOM } from 'jsdom';
import createDOMPurify from 'dompurify';

const window = new JSDOM('').window;
const DOMPurify = createDOMPurify(window);

const ALLOWED_HTML_TAGS = [
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'p', 'br', 'strong', 'b', 'em', 'i', 'u',
  'ul', 'ol', 'li', 'blockquote',
  'table', 'thead', 'tbody', 'tr', 'th', 'td',
  'a',
];

const ALLOWED_HTML_ATTR = ['href'];
const SAFE_URI_PATTERN = /^(?:https?:|mailto:)/i;
const FORMULA_PREFIX_PATTERN = /^[\t\r\n]*[=+\-@]/;
const MAX_CELL_LENGTH = 5000;

export function sanitizeHtmlPreview(dirtyHtml: string): string {
  if (!dirtyHtml) {
    return '';
  }

  return DOMPurify.sanitize(dirtyHtml, {
    ALLOWED_TAGS: ALLOWED_HTML_TAGS,
    ALLOWED_ATTR: ALLOWED_HTML_ATTR,
    ALLOWED_URI_REGEXP: SAFE_URI_PATTERN,
    ALLOW_DATA_ATTR: false,
  });
}

export function sanitizeSpreadsheetCell(value: string): string {
  if (!value) {
    return '';
  }

  const trimmed = value.slice(0, MAX_CELL_LENGTH);
  if (FORMULA_PREFIX_PATTERN.test(trimmed)) {
    return `'${trimmed}`;
  }
  return trimmed;
}
