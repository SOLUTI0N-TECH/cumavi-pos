import { describe, expect, it } from 'vitest';

import { uuidv7 } from './ids';
import { jwtExpiresAt } from './jwt';

describe('uuidv7', () => {
  it('has the version 7 and RFC variant bits', () => {
    expect(uuidv7()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('starts with the timestamp, so later ids sort after earlier ones', () => {
    const earlier = uuidv7(Date.UTC(2026, 9, 14));
    const later = uuidv7(Date.UTC(2026, 9, 15));
    expect(earlier < later).toBe(true);
    expect(earlier.slice(0, 8)).toBe(Date.UTC(2026, 9, 14).toString(16).padStart(12, '0').slice(0, 8));
  });
});

describe('jwtExpiresAt', () => {
  it('reads exp in milliseconds', () => {
    const payload = btoa(JSON.stringify({ sub: 'u1', exp: 1_800_000_000 })).replace(/=+$/, '');
    expect(jwtExpiresAt(`header.${payload}.signature`)).toBe(1_800_000_000_000);
  });

  it('returns null for something that is not a JWT', () => {
    expect(jwtExpiresAt('opaque')).toBeNull();
    expect(jwtExpiresAt('a.%%%.c')).toBeNull();
  });
});
