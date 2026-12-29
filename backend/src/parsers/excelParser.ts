import ExcelJS from 'exceljs';
import { sanitizeSpreadsheetCell } from '../security/sanitizer.js';

export interface ParsedSheet {
  name: string;
  rows: string[][];
}

export interface ParsedSpreadsheet {
  sheets: ParsedSheet[];
}

function cellToString(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) {
    return '';
  }
  if (typeof value === 'object') {
    if ('text' in value && typeof value.text === 'string') {
      return value.text;
    }
    if ('result' in value && value.result !== undefined) {
      return String(value.result);
    }
    if ('formula' in value && typeof value.formula === 'string') {
      return `=${value.formula}`;
    }
    return JSON.stringify(value);
  }
  return String(value);
}

export async function parseSpreadsheetBuffer(
  buffer: Buffer,
  extension: 'xlsx' | 'csv'
): Promise<ParsedSpreadsheet> {
  if (extension === 'csv') {
    const text = buffer.toString('utf-8').replace(/\r\n/g, '\n').trim();
    const rows = text
      .split('\n')
      .filter((line) => line.length > 0)
      .map((line) => line.split(',').map((cell) => sanitizeSpreadsheetCell(cell.trim())));
    return { sheets: [{ name: 'CSV', rows }] };
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);

  const sheets: ParsedSheet[] = [];
  workbook.eachSheet((worksheet) => {
    const rows: string[][] = [];
    worksheet.eachRow((row) => {
      const values = (row.values as ExcelJS.CellValue[]).slice(1);
      rows.push(values.map((cell) => sanitizeSpreadsheetCell(cellToString(cell))));
    });
    sheets.push({ name: worksheet.name, rows });
  });

  return { sheets };
}
