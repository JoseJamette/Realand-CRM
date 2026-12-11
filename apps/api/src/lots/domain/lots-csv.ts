/** CSV import/export of the lot inventory. Pure functions, unit tested. */
export const LOT_CSV_HEADER = ['block', 'number', 'area_m2', 'price', 'registration', 'notes'] as const;

export interface LotCsvRow {
  block: string;
  number: string;
  areaM2: number;
  price: number;
  registration: string | null;
  notes: string | null;
}

export interface CsvParseResult {
  rows: LotCsvRow[];
  errors: { line: number; message: string }[];
}

function escapeCell(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function lotsToCsv(lots: LotCsvRow[]): string {
  const lines = [LOT_CSV_HEADER.join(',')];
  for (const l of lots) {
    lines.push([l.block, l.number, l.areaM2, l.price, l.registration, l.notes].map(escapeCell).join(','));
  }
  return lines.join('\n') + '\n';
}

/** RFC-4180 style tokenizer: handles quoted cells, escaped quotes and newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  const src = text.replace(/^﻿/, '');

  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else inQuotes = false;
      } else cell += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',' || ch === ';') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

function toNumber(raw: string): number {
  const cleaned = raw.trim().replace(/\s/g, '');
  return cleaned === '' ? NaN : Number(cleaned);
}

export function parseLotsCsv(text: string): CsvParseResult {
  const table = parseCsv(text);
  const result: CsvParseResult = { rows: [], errors: [] };
  if (table.length === 0) {
    result.errors.push({ line: 1, message: 'The file is empty' });
    return result;
  }
  const header = table[0].map((h) => h.trim().toLowerCase());
  const idx = Object.fromEntries(LOT_CSV_HEADER.map((h) => [h, header.indexOf(h)]));
  const missing = ['block', 'number', 'area_m2', 'price'].filter((h) => idx[h] === -1);
  if (missing.length) {
    result.errors.push({ line: 1, message: `Missing required columns: ${missing.join(', ')}` });
    return result;
  }

  const seen = new Set<string>();
  table.slice(1).forEach((cells, i) => {
    const line = i + 2;
    const get = (k: string) => (idx[k] >= 0 ? (cells[idx[k]] ?? '').trim() : '');
    const block = get('block');
    const number = get('number');
    const areaM2 = toNumber(get('area_m2'));
    const price = toNumber(get('price'));

    if (!block || !number) return result.errors.push({ line, message: 'block and number are required' });
    if (!Number.isFinite(areaM2) || areaM2 <= 0) return result.errors.push({ line, message: 'area_m2 must be a positive number' });
    if (!Number.isInteger(price) || price <= 0) return result.errors.push({ line, message: 'price must be a positive integer' });
    const key = `${block}|${number}`;
    if (seen.has(key)) return result.errors.push({ line, message: `Duplicated lot ${block}-${number} in file` });
    seen.add(key);

    result.rows.push({ block, number, areaM2, price, registration: get('registration') || null, notes: get('notes') || null });
  });
  return result;
}
