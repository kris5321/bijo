import { describe, it, expect } from 'vitest';
import { validateFileBuffer } from '../../src/security/fileValidator.js';

const PNG_HEADER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]);
const JPEG_HEADER = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01]);
const WEBP_HEADER = Buffer.from([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20]);
const PDF_HEADER = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n', 'utf-8');
const FAKE_EXE_HEADER = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00, 0x04, 0x00, 0x00, 0x00]);
const FAKE_HTML_BUFFER = Buffer.from('<html><body><script>alert(1)</script></body></html>', 'utf-8');

describe('fileValidator - magic bytes (obrazy i PDF)', () => {
  it('akceptuje prawdziwe pliki PNG, JPG, WebP oraz PDF', async () => {
    const png = await validateFileBuffer(PNG_HEADER, 'zdjecie.png');
    expect(png.valid).toBe(true);
    expect(png.mimeType).toBe('image/png');

    const jpg = await validateFileBuffer(JPEG_HEADER, 'fotka.jpg');
    expect(jpg.valid).toBe(true);
    expect(jpg.mimeType).toBe('image/jpeg');

    const webp = await validateFileBuffer(WEBP_HEADER, 'grafika.webp');
    expect(webp.valid).toBe(true);
    expect(webp.mimeType).toBe('image/webp');

    const pdf = await validateFileBuffer(PDF_HEADER, 'dokument.pdf');
    expect(pdf.valid).toBe(true);
    expect(pdf.mimeType).toBe('application/pdf');
  });

  it('odrzuca plik wykonywalny (.exe) przemianowany na faktura.jpg', async () => {
    const result = await validateFileBuffer(FAKE_EXE_HEADER, 'faktura.jpg');
    expect(result.valid).toBe(false);
  });

  it('odrzuca plik HTML ze skryptem przemianowany na zdjecie.jpg', async () => {
    const result = await validateFileBuffer(FAKE_HTML_BUFFER, 'zdjecie.jpg');
    expect(result.valid).toBe(false);
  });

  it('odrzuca pusty plik', async () => {
    const result = await validateFileBuffer(Buffer.alloc(0), 'pusty.png');
    expect(result.valid).toBe(false);
  });
});
