'use client';

import { useTranslations } from 'next-intl';
import { useCallback } from 'react';

/**
 * Text of a form validation code (the zod `message`, same names as the
 * backend codes), from `panel.validation`. Unknown codes show as they are.
 */
export function useValidationText(): (code: string | undefined) => string | undefined {
  const t = useTranslations('panel.validation');
  return useCallback(
    (code) => {
      if (!code) return undefined;
      type Key = Parameters<typeof t>[0];
      return t.has(code as Key) ? t(code as Key) : code;
    },
    [t],
  );
}
