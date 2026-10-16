import { csvCell } from '@/panel/features/catalog/domain/export';
import type { StockMovement } from './stock';

// CSV of the movements history, with the same conventions as the products
// export (`;`, BOM, decimal comma). Texts come translated from the view.

export interface MovementCsvTexts {
  columns: { date: string; product: string; variant: string; type: string; delta: string; after: string; detail: string; user: string };
  type: (movement: StockMovement) => string;
  detail: (movement: StockMovement) => string;
  date: (iso: string) => string;
}

export function movementsCsv(movements: readonly StockMovement[], texts: MovementCsvTexts): string {
  const { columns } = texts;
  const header = [
    columns.date,
    columns.product,
    columns.variant,
    columns.type,
    columns.delta,
    columns.after,
    columns.detail,
    columns.user,
  ];
  const rows = movements.map((movement) => [
    texts.date(movement.createdAt),
    movement.productName,
    movement.variantLabel,
    texts.type(movement),
    // A leading "+" would read as a formula; the sign of a negative delta is enough.
    String(movement.delta),
    String(movement.stockAfter),
    texts.detail(movement),
    movement.userName,
  ]);
  return `﻿${[header, ...rows].map((row) => row.map(csvCell).join(';')).join('\r\n')}\r\n`;
}
