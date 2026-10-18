import { describe, expect, it } from 'vitest';

import { columnName, crc32, toCsv, toXlsx } from './spreadsheet';

const sheet = {
  name: 'Ventas',
  columns: [{ header: 'Día' }, { header: 'Ventas', kind: 'number' as const }, { header: 'Neto', kind: 'money' as const }, { header: 'Margen', kind: 'percent' as const }],
  rows: [
    ['2026-10-16', 12, 1520.5, 0.4235],
    ['=SUM(A1)', 3, 99, null],
  ],
};

describe('spreadsheet exports', () => {
  it('writes CSV with a BOM, semicolons, decimal commas and no formulas', () => {
    const csv = toCsv(sheet);
    expect(csv.startsWith('﻿Día;Ventas;Neto;Margen\r\n')).toBe(true);
    expect(csv).toContain('2026-10-16;12;1520,50;42,4\r\n');
    expect(csv).toContain("'=SUM(A1);3;99,00;\r\n");
  });

  it('names columns like Excel', () => {
    expect([0, 25, 26, 701, 702].map(columnName)).toEqual(['A', 'Z', 'AA', 'ZZ', 'AAA']);
  });

  it('computes the zip CRC-32', () => {
    expect(crc32(new TextEncoder().encode('hello'))).toBe(0x3610a686);
  });

  it('builds a zip whose parts are the workbook, the styles and one sheet per table', () => {
    const file = toXlsx([sheet, { ...sheet, name: 'ventas' }]);
    expect([...file.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
    const text = new TextDecoder().decode(file);
    for (const part of ['[Content_Types].xml', 'xl/workbook.xml', 'xl/styles.xml', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml']) {
      expect(text).toContain(part);
    }
    // Numbers stay numbers with their style; repeated sheet names get a suffix.
    expect(text).toContain('<c r="C2" s="2"><v>1520.5</v></c>');
    expect(text).toContain('name="ventas 2"');
    const end = new DataView(file.buffer, file.length - 22);
    expect(end.getUint32(0, true)).toBe(0x06054b50);
    expect(end.getUint16(10, true)).toBe(7);
  });
});
