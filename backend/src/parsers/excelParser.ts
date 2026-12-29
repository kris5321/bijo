import ExcelJS from 'exceljs';
import { sanitizeSpreadsheetCell } from '../security/sanitizer.js';

export interface ParsedSheet {
  name: string;
  rows: string[][];
  truncated?: boolean;
}

export interface ParsedSpreadsheet {
  sheets: ParsedSheet[];
}

const MAX_SHEETS = 10;
const MAX_ROWS_PER_SHEET = 500;
const MAX_COLUMNS_PER_ROW = 50;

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

function parseCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(sanitizeSpreadsheetCell(current.trim()));
      current = '';
      if (cells.length >= MAX_COLUMNS_PER_ROW) {
        return cells;
      }
    } else {
      current += ch;
    }
  }
  cells.push(sanitizeSpreadsheetCell(current.trim()));
  return cells;
}

export async function parseSpreadsheetBuffer(
  buffer: Buffer,
  extension: 'xlsx' | 'csv'
): Promise<ParsedSpreadsheet> {
  if (extension === 'csv') {
    const lines = buffer
      .toString('utf-8')
      .replace(/\r\n/g, '\n')
      .split('\n')
      .filter((line) => line.trim().length > 0);

    const truncated = lines.length > MAX_ROWS_PER_SHEET;
    const rows = lines.slice(0, MAX_ROWS_PER_SHEET).map(parseCsvLine);
    return { sheets: [{ name: 'CSV', rows, truncated }] };
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);

  const sheets: ParsedSheet[] = [];
  workbook.eachSheet((worksheet) => {
    if (sheets.length >= MAX_SHEETS) {
      return;
    }
    const rows: string[][] = [];
    let truncated = false;

    worksheet.eachRow((row) => {
      if (rows.length >= MAX_ROWS_PER_SHEET) {
        truncated = true;
        return;
      }
      const values = (row.values as ExcelJS.CellValue[]).slice(1, MAX_COLUMNS_PER_ROW + 1);
      rows.push(values.map((cell) => sanitizeSpreadsheetCell(cellToString(cell))));
    });

    sheets.push({ name: worksheet.name, rows, truncated });
  });

  return { sheets };
}
