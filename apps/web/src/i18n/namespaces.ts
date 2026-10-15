import type { AbstractIntlMessages } from 'next-intl';

/** Texts the store's client components use; the panel's never reach a store page. */
export const STORE_NAMESPACES = [
  'store',
  'weekdays',
  'catalog',
  'product',
  'quantity',
  'cart',
  'checkout',
  'payment',
  'confirmation',
  'whatsapp',
  'orderImport',
] as const;

/** Texts the business panel's client components use. */
export const PANEL_NAMESPACES = ['panel', 'errors'] as const;

/** Only the given namespaces, to keep each area's client payload small. */
export function pickMessages(
  messages: AbstractIntlMessages,
  namespaces: readonly string[],
): AbstractIntlMessages {
  return Object.fromEntries(
    namespaces.filter((namespace) => namespace in messages).map((namespace) => [namespace, messages[namespace]!]),
  );
}
