import { ValidationError } from 'class-validator';
import { unprocessable } from './app-error';

function collect(
  errors: ValidationError[],
  parent = '',
  fields: Record<string, string[]> = {},
): Record<string, string[]> {
  for (const error of errors) {
    const path = parent ? `${parent}.${error.property}` : error.property;
    if (error.constraints) {
      fields[path] = Object.values(error.constraints);
    }
    if (error.children?.length) {
      collect(error.children, path, fields);
    }
  }
  return fields;
}

/** `ValidationPipe` → 422 `validationFailed` con `details.fields`. */
export function validationExceptionFactory(errors: ValidationError[]) {
  return unprocessable('validationFailed', 'Validation failed', {
    fields: collect(errors),
  });
}
