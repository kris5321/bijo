import { describe, it, expect } from 'vitest';
import ExcelJS from 'exceljs';
import { validateFileBuffer } from '../../src/security/fileValidator.js';

const PNG_HEADER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52]);
const JPEG_HEADER = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01]);
const WEBP_HEADER = Buffer.from([0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20]);
const PDF_HEADER = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n', 'utf-8');
const FAKE_EXE_HEADER = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00, 0x04, 0x00, 0x00, 0x00]);
const FAKE_HTML_BUFFER = Buffer.from('<html><body><script>alert(1)</script></body></html>', 'utf-8');
const SVG_XSS_BUFFER = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>', 'utf-8');

function createMinimalStoredZip(entries: Array<{ name: string; content: string }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf-8');
    const dataBuf = Buffer.from(entry.content, 'utf-8');

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt32LE(dataBuf.length, 18);
    localHeader.writeUInt32LE(dataBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localParts.push(localHeader, nameBuf, dataBuf);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt32LE(dataBuf.length, 20);
    centralHeader.writeUInt32LE(dataBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt32LE(offset, 42);
    centralParts.push(centralHeader, nameBuf);

    offset += localHeader.length + nameBuf.length + dataBuf.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

async function createSampleXlsxBuffer(): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Dane');
  sheet.addRow(['Produkt', 'Cena']);
  sheet.addRow(['Jabłko', 3.5]);
  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

function createSampleDocxBuffer(): Buffer {
  return createMinimalStoredZip([
    {
      name: '[Content_Types].xml',
      content:
        '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    },
    {
      name: 'word/document.xml',
      content:
        '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Hello</w:t></w:r></w:p></w:body></w:document>',
    },
  ]);
}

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

describe('fileValidator - Office (.docx, .xlsx), CSV i blokada SVG', () => {
  it('akceptuje poprawny plik Excel (.xlsx) i przypisuje kategorię spreadsheets', async () => {
    const xlsxBuffer = await createSampleXlsxBuffer();
    const result = await validateFileBuffer(xlsxBuffer, 'raport.xlsx');
    expect(result.valid).toBe(true);
    expect(result.extension).toBe('xlsx');
    expect(result.category).toBe('spreadsheets');
  });

  it('akceptuje poprawny plik Word (.docx) i przypisuje kategorię documents', async () => {
    const docxBuffer = createSampleDocxBuffer();
    const result = await validateFileBuffer(docxBuffer, 'umowa.docx');
    expect(result.valid).toBe(true);
    expect(result.extension).toBe('docx');
    expect(result.category).toBe('documents');
  });

  it('akceptuje tekstowy plik CSV i przypisuje kategorię spreadsheets', async () => {
    const csvBuffer = Buffer.from('imie,wiek\nJan,25\nAnna,30\n', 'utf-8');
    const result = await validateFileBuffer(csvBuffer, 'dane.csv');
    expect(result.valid).toBe(true);
    expect(result.mimeType).toBe('text/csv');
    expect(result.category).toBe('spreadsheets');
  });

  it('odrzuca plik SVG ze skryptem XSS (zarówno jako .svg, jak i .png)', async () => {
    expect((await validateFileBuffer(SVG_XSS_BUFFER, 'logo.svg')).valid).toBe(false);
    expect((await validateFileBuffer(SVG_XSS_BUFFER, 'logo.png')).valid).toBe(false);
  });

  it('odrzuca plik binarny (.exe) przemianowany na dane.csv', async () => {
    const result = await validateFileBuffer(FAKE_EXE_HEADER, 'dane.csv');
    expect(result.valid).toBe(false);
  });
});
