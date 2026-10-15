/**
 * Expiry of a JWT in epoch milliseconds, read from its `exp` claim without
 * verifying it (the server verifies; the client only schedules the renewal).
 * Returns null when the token cannot be read.
 */
export function jwtExpiresAt(token: string): number | null {
  const payload = token.split('.')[1];
  if (!payload) return null;
  try {
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
    const exp = (JSON.parse(json) as { exp?: unknown }).exp;
    return typeof exp === 'number' ? exp * 1000 : null;
  } catch {
    return null;
  }
}
