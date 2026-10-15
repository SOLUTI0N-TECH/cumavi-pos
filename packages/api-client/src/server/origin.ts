/**
 * True when a request was made by a page of this same site: blocks other
 * sites from asking our session routes for a token (CSRF).
 *
 * It does NOT tell the panel apart from a store page: both are the same
 * origin. That is why store pages must never run third-party scripts or
 * tenant HTML (docs/paneles/README.md §7, PAN-S1 to PAN-S3).
 */
export function isSameSiteRequest(request: Request, allowedOrigins: readonly string[] = []): boolean {
  const fetchSite = request.headers.get('sec-fetch-site');
  if (fetchSite && fetchSite !== 'same-origin') return false;

  const origin = request.headers.get('origin');
  if (!origin) return false;
  return origin === new URL(request.url).origin || allowedOrigins.includes(origin);
}
