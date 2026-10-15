/** Lowercase without accents, so "potosi" finds "Potosí" (same rule as the app's search). */
export function normalizeSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

/** Whether any of the fields contains the query, ignoring case and accents. */
export function matchesSearch(query: string, fields: readonly (string | null | undefined)[]): boolean {
  const needle = normalizeSearch(query);
  if (!needle) return true;
  return fields.some((field) => field && normalizeSearch(field).includes(needle));
}

/** `+591 7654 3210` for a Bolivian E.164 phone; other numbers stay as they are. */
export function formatPhone(phoneE164: string | null | undefined): string {
  if (!phoneE164) return '';
  const digits = phoneE164.replace(/\D/g, '');
  return digits.length === 11 && digits.startsWith('591')
    ? `+591 ${digits.slice(3, 7)} ${digits.slice(7)}`
    : phoneE164;
}

/** `https://wa.me/591…` for a phone in E.164, or null without a phone. */
export function whatsappUrl(phoneE164: string | null | undefined): string | null {
  const digits = phoneE164?.replace(/\D/g, '');
  return digits ? `https://wa.me/${digits}` : null;
}

/** Simulated latency of the mock repositories, so loading states are visible. */
export function mockDelay(ms = 250): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
