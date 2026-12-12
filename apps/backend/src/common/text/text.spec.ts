import {
  normalizeName,
  slugify,
  SLUG_PATTERN,
  toBolivianE164,
  nationalNumber,
} from './text';

describe('text', () => {
  it('normalizes names ignoring case, accents and spaces', () => {
    expect(normalizeName('  Cálzado   Niños ')).toBe('calzado ninos');
    expect(normalizeName('CALZADO')).toBe(normalizeName('calzado'));
  });

  it('builds valid slugs', () => {
    expect(slugify('Illimani Store')).toBe('illimani-store');
    expect(slugify('Ferretería Ñandú & Cía.')).toBe('ferreteria-nandu-cia');
    expect(slugify('A')).toBe('a-shop');
    expect(
      SLUG_PATTERN.test(
        slugify('Tienda de ropa y calzado para toda la familia'),
      ),
    ).toBe(true);
  });

  it('normalizes Bolivian mobile numbers', () => {
    expect(toBolivianE164('76543210')).toBe('+59176543210');
    expect(toBolivianE164('+591 7654 3210')).toBe('+59176543210');
    expect(toBolivianE164('59160000000')).toBe('+59160000000');
    expect(toBolivianE164('56543210')).toBeNull();
    expect(toBolivianE164('7654321')).toBeNull();
    expect(nationalNumber('+59176543210')).toBe('76543210');
  });
});
