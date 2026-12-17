import { describe, expect, it } from 'vitest';

import { buildPanelCsp, originOf, withApiVersion } from './csp';
import { safeNextPath } from './session-routes';

describe('buildPanelCsp', () => {
  it('only runs scripts with the request nonce and blocks framing', () => {
    const csp = buildPanelCsp({ nonce: 'abc', isDev: false, apiOrigin: 'https://api.cumavi.shop' });
    expect(csp).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic'");
    expect(csp).not.toContain('unsafe-eval');
    expect(csp).toContain("connect-src 'self' https://api.cumavi.shop wss://api.cumavi.shop;");
    expect(csp).toContain("frame-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain('upgrade-insecure-requests');
  });

  it('allows what the dev server needs, and http localhost APIs', () => {
    const csp = buildPanelCsp({ nonce: 'abc', isDev: true, apiOrigin: 'http://localhost:3333' });
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).toContain('ws:');
    expect(csp).not.toContain('upgrade-insecure-requests');
    // Photos the local backend serves under /uploads.
    expect(csp).toContain("img-src 'self' data: blob: https: http://localhost:3333");
  });
});

describe('withApiVersion', () => {
  it('adds /v1 to the base URL the store and the app use', () => {
    expect(withApiVersion('http://localhost:3000')).toBe('http://localhost:3000/v1');
    expect(withApiVersion('https://api.cumavi.shop/')).toBe('https://api.cumavi.shop/v1');
  });

  it('accepts a URL that already ends in /v1', () => {
    expect(withApiVersion('http://localhost:3000/v1')).toBe('http://localhost:3000/v1');
    expect(withApiVersion('http://localhost:3000/v1/')).toBe('http://localhost:3000/v1');
  });
});

describe('originOf', () => {
  it('drops the path and tolerates bad values', () => {
    expect(originOf('http://localhost:3333/v1')).toBe('http://localhost:3333');
    expect(originOf('not a url')).toBeNull();
    expect(originOf(undefined)).toBeNull();
  });
});

describe('safeNextPath', () => {
  it('only returns to panel pages', () => {
    expect(safeNextPath('/panel/illimani-store/')).toBe('/panel/illimani-store/');
    expect(safeNextPath('https://evil.test')).toBe('/panel/');
    expect(safeNextPath('//evil.test/panel/')).toBe('/panel/');
    expect(safeNextPath(null)).toBe('/panel/');
  });
});
