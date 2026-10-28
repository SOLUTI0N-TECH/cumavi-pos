/**
 * CSV for Excel in Bolivia: `;` between cells, a BOM so accents survive, and
 * cells that start like a formula escaped (CSV injection).
 */
export function toCsv(rows: readonly (readonly string[])[]): string {
  const cell = (value: string) => {
    const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return `﻿${rows.map((row) => row.map(cell).join(';')).join('\r\n')}\r\n`;
}

/** Amounts with a decimal comma, as Excel reads them in Bolivia. */
export function csvMoney(value: number): string {
  return value.toFixed(2).replace('.', ',');
}

/** Saves the CSV as `<name>-<today>.csv`. */
export function downloadCsv(name: string, csv: string): void {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}
