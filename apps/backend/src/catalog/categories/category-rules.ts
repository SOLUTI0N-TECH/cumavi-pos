import { unprocessable } from '../../common/errors/app-error';
import { cleanText } from '../../common/text/text';

export const CATEGORY_NAME_MIN = 2;
export const CATEGORY_NAME_MAX = 30;

/** Nombre limpio de 2 a 30 caracteres (CAT-R1) o `categoryNameInvalid`. */
export function validCategoryName(raw: string): string {
  const name = cleanText(raw);
  if (name.length < CATEGORY_NAME_MIN || name.length > CATEGORY_NAME_MAX) {
    throw unprocessable(
      'categoryNameInvalid',
      `Category names need ${CATEGORY_NAME_MIN} to ${CATEGORY_NAME_MAX} characters`,
      { name: raw },
    );
  }
  return name;
}
