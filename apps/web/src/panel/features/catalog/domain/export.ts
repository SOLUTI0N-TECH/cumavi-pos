import type { ProductSummary } from './product';

// CSV of the product list. `;` and a BOM, so Excel with Spanish (Bolivia)
// settings opens it in columns and with accents; amounts with a decimal comma.

export interface CsvColumns {
  name: string;
  category: string;
  sku: string;
  barcode: string;
  price: string;
  cost: string;
  stock: string;
  online: string;
  status: string;
  yes: string;
  no: string;
  active: string;
  archived: string;
}

const amount = (value: number | null | undefined) => (value === null || value === undefined ? '' : value.toFixed(2).replace('.', ','));

/** Quotes a cell when needed; cells that look like formulas get a leading `'` (CSV injection). */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function productsCsv(
  products: readonly ProductSummary[],
  categoryName: (id: string) => string,
  columns: CsvColumns,
  { includeCost }: { includeCost: boolean },
): string {
  const header = [
    columns.name,
    columns.category,
    columns.sku,
    columns.barcode,
    columns.price,
    ...(includeCost ? [columns.cost] : []),
    columns.stock,
    columns.online,
    columns.status,
  ];
  const rows = products.map((product) => [
    product.name,
    categoryName(product.categoryId),
    product.sku ?? '',
    product.barcode ?? '',
    amount(product.salePrice),
    ...(includeCost ? [amount(product.costPrice)] : []),
    String(product.stock),
    product.showOnline ? columns.yes : columns.no,
    product.isActive ? columns.active : columns.archived,
  ]);
  return `﻿${[header, ...rows].map((row) => row.map(csvCell).join(';')).join('\r\n')}\r\n`;
}
