import { AppError } from '../../common/errors/app-error';
import {
  assertCodeFormat,
  assertNoRepeatedCodes,
  combinations,
  escapeLike,
  normalizeCode,
  validOptions,
  validProductName,
  valuesFor,
  variantKey,
  variantLabel,
} from './product-rules';
import { nextSku, skuPrefix, variantSku } from './sku';

const codeOf = (fn: () => unknown) => {
  try {
    fn();
    return null;
  } catch (error) {
    return (error as AppError).code;
  }
};

describe('product rules', () => {
  const options = [
    { name: 'Color', values: ['Rojo', 'Azul'] },
    { name: 'Talla', values: ['38', '40'] },
  ];

  it('builds keys and labels like the app', () => {
    expect(variantKey(['Rojo', '40'])).toBe('rojo/40');
    expect(variantLabel(['Rojo', '40'])).toBe('Rojo · 40');
    expect(combinations(options)).toEqual([
      ['Rojo', '38'],
      ['Rojo', '40'],
      ['Azul', '38'],
      ['Azul', '40'],
    ]);
  });

  it('validates options', () => {
    expect(validOptions([{ name: ' Color ', values: [' Rojo '] }])).toEqual([
      { name: 'Color', values: ['Rojo'] },
    ]);
    expect(
      codeOf(() =>
        validOptions([
          { name: 'Color', values: ['Rojo'] },
          { name: 'color', values: ['Azul'] },
        ]),
      ),
    ).toBe('incompleteVariantOptions');
    expect(
      codeOf(() => validOptions([{ name: 'Color', values: ['Rojo', 'rojo'] }])),
    ).toBe('incompleteVariantOptions');
    expect(codeOf(() => validOptions([{ name: 'Color', values: [] }]))).toBe(
      'incompleteVariantOptions',
    );
  });

  it('maps option values case-insensitively', () => {
    expect(valuesFor(options, { talla: '40', COLOR: 'rojo' })).toEqual([
      'Rojo',
      '40',
    ]);
    expect(
      codeOf(() => valuesFor(options, { Color: 'Verde', Talla: '40' })),
    ).toBe('incompleteVariantOptions');
    expect(codeOf(() => valuesFor(options, { Color: 'Rojo' }))).toBe(
      'incompleteVariantOptions',
    );
  });

  it('normalizes and validates codes', () => {
    expect(normalizeCode(' cal-001 roj ')).toBe('CAL-001ROJ');
    expect(normalizeCode('   ')).toBeNull();
    expect(codeOf(() => assertCodeFormat('sku', 'A'))).toBe('invalidSku');
    expect(codeOf(() => assertCodeFormat('barcode', '123'))).toBe(
      'invalidBarcode',
    );
    expect(
      codeOf(() => assertCodeFormat('barcode', '7771234567890')),
    ).toBeNull();
    expect(codeOf(() => assertNoRepeatedCodes(['A1', 'B2', 'A1']))).toBe(
      'productCodeRepeated',
    );
  });

  it('validates the name', () => {
    expect(validProductName('  Zapatillas   urbanas ')).toBe(
      'Zapatillas urbanas',
    );
    expect(codeOf(() => validProductName('ab'))).toBe('productNameTooShort');
  });

  it('escapes LIKE wildcards', () => {
    expect(escapeLike('50%_off\\')).toBe('50\\%\\_off\\\\');
  });
});

describe('sku suggestion', () => {
  it('uses the category prefix and the next number', () => {
    expect(skuPrefix('Calzado')).toBe('CAL');
    expect(skuPrefix('Artículos de baño')).toBe('ART');
    expect(skuPrefix('TV')).toBe('PRD');
    expect(nextSku('CAL', ['CAL-001', 'CAL-003-ROJ-38', 'ROP-009'])).toBe(
      'CAL-004',
    );
    expect(nextSku('CAL', [])).toBe('CAL-001');
    expect(variantSku('CAL-004', ['Rojo', '38'])).toBe('CAL-004-ROJ-38');
  });
});
