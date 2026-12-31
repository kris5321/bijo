import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import ExcelJS from 'exceljs';
import { createDatabase, type AppDatabase } from '../../src/db/database.js';
import { createApp } from '../../src/app.js';

const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);
const VALID_PDF = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\n', 'utf-8');

function createMinimalDocx(text: string): Buffer {
  const entries = [
    {
      name: '[Content_Types].xml',
      content:
        '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    },
    {
      name: '_rels/.rels',
      content:
        '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    },
    {
      name: 'word/document.xml',
      content: `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p></w:body></w:document>`,
    },
  ];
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

describe('GET /api/files/:id/preview - podgląd wszystkich formatów + IDOR', () => {
  let db: AppDatabase;
  let uploadsDir: string;

  beforeEach(() => {
    db = createDatabase(':memory:');
    uploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bijo-preview-'));
  });

  afterEach(() => {
    db.close();
    fs.rmSync(uploadsDir, { recursive: true, force: true });
  });

  async function loginAs(app: ReturnType<typeof createApp>, email: string) {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send({ email, password: 'Bezpieczne1!' });
    await agent.post('/api/auth/login').send({ email, password: 'Bezpieczne1!' });
    return agent;
  }

  it(
    'zwraca podgląd obrazu PNG, PDF, arkusza XLSX oraz dokumentu DOCX',
    async () => {
      const app = createApp({ db, uploadsDir });
    const userA = await loginAs(app, 'a@gmail.com');

    // 1. Obraz PNG
    const pngUpload = await userA.post('/api/files').attach('file', VALID_PNG, 'logo.png');
    const pngPreview = await userA.get(`/api/files/${pngUpload.body.file.id}/preview`);
    expect(pngPreview.status).toBe(200);
    expect(pngPreview.headers['content-type']).toContain('image/png');
    expect(pngPreview.headers['x-content-type-options']).toBe('nosniff');

    // 2. PDF
    const pdfUpload = await userA.post('/api/files').attach('file', VALID_PDF, 'umowa.pdf');
    const pdfPreview = await userA.get(`/api/files/${pdfUpload.body.file.id}/preview`);
    expect(pdfPreview.status).toBe(200);
    expect(pdfPreview.headers['content-type']).toContain('application/pdf');
    expect(pdfPreview.headers['content-disposition']).toContain('inline');

    // 3. Excel (.xlsx)
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Arkusz1');
    ws.addRow(['Nazwa', 'Formula']);
    ws.addRow(['Test', '=CMD|calc']);
    const xlsxBuffer = Buffer.from(await wb.xlsx.writeBuffer());
    const xlsxUpload = await userA.post('/api/files').attach('file', xlsxBuffer, 'budzet.xlsx');
    const xlsxPreview = await userA.get(`/api/files/${xlsxUpload.body.file.id}/preview`);
    expect(xlsxPreview.status).toBe(200);
    expect(xlsxPreview.body.kind).toBe('spreadsheet');
    expect(xlsxPreview.body.sheets[0].rows[1][1].startsWith("'")).toBe(true);

    // 4. Word (.docx)
    const docxUpload = await userA
      .post('/api/files')
      .attach('file', createMinimalDocx('Notatka testowa'), 'notatka.docx');
    const docxPreview = await userA.get(`/api/files/${docxUpload.body.file.id}/preview`);
    expect(docxPreview.status).toBe(200);
    expect(docxPreview.body.kind).toBe('document');
    expect(docxPreview.body.html).toContain('Notatka testowa');
    expect(docxPreview.body.html).not.toContain('<script>');
    },
    15000
  );

  it('blokuje podgląd cudzego pliku (IDOR)', async () => {
    const app = createApp({ db, uploadsDir });
    const userA = await loginAs(app, 'a@gmail.com');
    const userB = await loginAs(app, 'b@gmail.com');

    const pngUpload = await userA.post('/api/files').attach('file', VALID_PNG, 'prywatne.png');
    const res = await userB.get(`/api/files/${pngUpload.body.file.id}/preview`);
    expect(res.status).toBe(404);
  });
});
