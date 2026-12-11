import { LotCsvRow, lotsToCsv, parseCsv, parseLotsCsv } from './lots-csv';

describe('parseCsv', () => {
  it('handles quotes, escaped quotes, CRLF and a BOM', () => {
    const text = '﻿a,b\r\n"x, y","he said ""hi"""\r\n';
    expect(parseCsv(text)).toEqual([
      ['a', 'b'],
      ['x, y', 'he said "hi"'],
    ]);
  });

  it('accepts semicolon separators (Excel in Spanish locale)', () => {
    expect(parseCsv('a;b\n1;2')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('keeps newlines inside quoted cells and skips blank lines', () => {
    expect(parseCsv('a\n"line1\nline2"\n\n')).toEqual([['a'], ['line1\nline2']]);
  });
});

describe('parseLotsCsv', () => {
  const header = 'block,number,area_m2,price,registration,notes';

  it('parses valid rows', () => {
    const res = parseLotsCsv(`${header}\nA,1,1200.5,150000000,040-1,Esquinero\nB,2,900,90000000,,`);
    expect(res.errors).toEqual([]);
    expect(res.rows).toEqual([
      { block: 'A', number: '1', areaM2: 1200.5, price: 150000000, registration: '040-1', notes: 'Esquinero' },
      { block: 'B', number: '2', areaM2: 900, price: 90000000, registration: null, notes: null },
    ]);
  });

  it('accepts columns in any order and case', () => {
    const res = parseLotsCsv('PRICE,Number,Block,Area_M2\n1000,7,C,50');
    expect(res.rows[0]).toMatchObject({ block: 'C', number: '7', areaM2: 50, price: 1000 });
  });

  it('reports missing required columns', () => {
    const res = parseLotsCsv('block,number\nA,1');
    expect(res.rows).toHaveLength(0);
    expect(res.errors[0].message).toMatch(/area_m2, price/);
  });

  it('reports invalid rows with their line number and keeps the valid ones', () => {
    const res = parseLotsCsv(`${header}\nA,1,abc,100,,\nA,2,100,-5,,\nA,3,100,100.5,,\n,4,100,100,,\nA,5,100,100,,`);
    expect(res.rows.map((r) => r.number)).toEqual(['5']);
    expect(res.errors.map((e) => e.line)).toEqual([2, 3, 4, 5]);
  });

  it('detects duplicated lots inside the same file', () => {
    const res = parseLotsCsv(`${header}\nA,1,100,100,,\nA,1,200,200,,`);
    expect(res.rows).toHaveLength(1);
    expect(res.errors[0]).toEqual({ line: 3, message: 'Duplicated lot A-1 in file' });
  });

  it('reports an empty file', () => {
    expect(parseLotsCsv('').errors[0].message).toBe('The file is empty');
  });
});

describe('lotsToCsv', () => {
  it('round-trips through parseLotsCsv, escaping commas and quotes', () => {
    const rows: LotCsvRow[] = [
      { block: 'A', number: '1', areaM2: 1000.25, price: 120000000, registration: '040-9', notes: 'Vista "lago", esquina' },
      { block: 'B', number: '10', areaM2: 800, price: 80000000, registration: null, notes: null },
    ];
    const csv = lotsToCsv(rows);
    expect(csv.split('\n')[0]).toBe('block,number,area_m2,price,registration,notes');
    expect(parseLotsCsv(csv).rows).toEqual(rows);
  });
});
