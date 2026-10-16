import { describe, expect, it } from 'vitest';

import { csvCell, productsCsv } from './export';
import type { ProductSummary } from './product';

const columns = {
  name: 'Nombre',
  category: 'Categoría',
  sku: 'SKU',
  barcode: 'Código',
  price: 'Precio',
  cost: 'Costo',
  stock: 'Stock',
  online: 'En línea',
  status: 'Estado',
  yes: 'Sí',
  no: 'No',
  active: 'Activo',
  archived: 'Archivado',
};

const product: ProductSummary = {
  id: 'p-1',
  name: 'Polera "básica"; blanca',
  categoryId: 'clothing',
  salePrice: 89.5,
  costPrice: 40,
  hasVariants: false,
  variantCount: 0,
  isActive: true,
  showOnline: false,
  sku: 'ROP-001',
  barcode: null,
  imageUrl: null,
  stock: 12,
  stockLevel: 'ok',
};

describe('productsCsv', () => {
  it('writes a BOM, semicolons and decimal commas, quoting when needed', () => {
    const csv = productsCsv([product], () => 'Ropa', columns, { includeCost: true });
    expect(csv.startsWith('﻿Nombre;Categoría;SKU;Código;Precio;Costo;Stock;En línea;Estado\r\n')).toBe(true);
    expect(csv).toContain('"Polera ""básica""; blanca";Ropa;ROP-001;;89,50;40,00;12;No;Activo');
  });

  it('leaves the cost out without product.view_cost (PRO-R12)', () => {
    const csv = productsCsv([product], () => 'Ropa', columns, { includeCost: false });
    expect(csv).not.toContain('Costo');
    expect(csv).not.toContain('40,00');
  });

  it('neutralizes cells that a spreadsheet would run as formulas', () => {
    expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(csvCell('-5')).toBe("'-5");
  });
});
