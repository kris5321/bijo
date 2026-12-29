import { describe, it, expect } from 'vitest';
import ExcelJS from 'exceljs';
import { parseSpreadsheetBuffer } from '../../src/parsers/excelParser.js';
import { parseWordBuffer } from '../../src/parsers/wordParser.js';

function createMinimalDocxBuffer(paragraphText: string): Buffer {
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
      content: `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${paragraphText}</w:t></w:r></w:p></w:body></w:document>`,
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

describe('parsers - excelParser i wordParser', () => {
  it('parsuje arkusz .xlsx do tabeli i neutralizuje niebezpieczne formuły', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Sprzedaz');
    sheet.addRow(['Produkt', 'Notatka']);
    sheet.addRow(['Laptop', "=CMD|' /C calc'!A0"]);
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());

    const parsed = await parseSpreadsheetBuffer(buffer, 'xlsx');
    expect(parsed.sheets).toHaveLength(1);
    expect(parsed.sheets[0].name).toBe('Sprzedaz');
    expect(parsed.sheets[0].rows[0]).toEqual(['Produkt', 'Notatka']);
    expect(parsed.sheets[0].rows[1][0]).toBe('Laptop');
    expect(parsed.sheets[0].rows[1][1].startsWith("'")).toBe(true);
  });

  it('parsuje plik .csv do tabeli i neutralizuje formuły', async () => {
    const csv = Buffer.from('Imie,Wartosc\nJan,=SUM(1+1)\nAnna,42\n', 'utf-8');
    const parsed = await parseSpreadsheetBuffer(csv, 'csv');

    expect(parsed.sheets).toHaveLength(1);
    expect(parsed.sheets[0].rows[0]).toEqual(['Imie', 'Wartosc']);
    expect(parsed.sheets[0].rows[1][1].startsWith("'")).toBe(true);
    expect(parsed.sheets[0].rows[2]).toEqual(['Anna', '42']);
  });

  it('konwertuje plik .docx na bezpieczny HTML bez wykonywalnych tagów script', async () => {
    const docx = createMinimalDocxBuffer('Raport kwartalny 2026 &lt;script&gt;alert(1)&lt;/script&gt;');
    const html = await parseWordBuffer(docx);

    expect(html).toContain('Raport kwartalny 2026');
    expect(html).not.toContain('<script>');
  });
});
