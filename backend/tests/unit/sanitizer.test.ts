import { describe, it, expect } from 'vitest';
import { sanitizeHtmlPreview, sanitizeSpreadsheetCell } from '../../src/security/sanitizer.js';

describe('sanitizer - ochrona przed Stored XSS i formułami Excela', () => {
  describe('sanitizeHtmlPreview', () => {
    it('usuwa tagi script, atrybuty onerror/onload i linki javascript:', () => {
      const dirty =
        '<p>Bezpieczny tekst</p><script>alert(1)</script><img src="x" onerror="alert(2)"><a href="javascript:alert(3)">Klik</a><iframe src="https://evil.test"></iframe>';
      const clean = sanitizeHtmlPreview(dirty);

      expect(clean).toContain('<p>Bezpieczny tekst</p>');
      expect(clean).not.toContain('<script');
      expect(clean).not.toContain('onerror');
      expect(clean).not.toContain('javascript:');
      expect(clean).not.toContain('<iframe');
    });

    it('zachowuje bezpieczne tagi formatowania dokumentu Word', () => {
      const html = '<h1>Tytuł</h1><p>Tekst <strong>pogrubiony</strong> i <em>kursywa</em></p><ul><li>Punkt 1</li></ul>';
      const clean = sanitizeHtmlPreview(html);

      expect(clean).toContain('<h1>Tytuł</h1>');
      expect(clean).toContain('<strong>pogrubiony</strong>');
      expect(clean).toContain('<li>Punkt 1</li>');
    });
  });

  describe('sanitizeSpreadsheetCell', () => {
    it('neutralizuje formuły zaczynające się od =, +, -, @ (CSV / Formula Injection)', () => {
      expect(sanitizeSpreadsheetCell("=CMD|' /C calc'!A0").startsWith("'")).toBe(true);
      expect(sanitizeSpreadsheetCell('+1+1').startsWith("'")).toBe(true);
      expect(sanitizeSpreadsheetCell('-2+3').startsWith("'")).toBe(true);
      expect(sanitizeSpreadsheetCell('@SUM(A1:A5)').startsWith("'")).toBe(true);
    });

    it('nie modyfikuje zwykłego tekstu i liczb', () => {
      expect(sanitizeSpreadsheetCell('Raport sprzedaży 2026')).toBe('Raport sprzedaży 2026');
      expect(sanitizeSpreadsheetCell('125.50')).toBe('125.50');
      expect(sanitizeSpreadsheetCell('')).toBe('');
    });
  });
});
