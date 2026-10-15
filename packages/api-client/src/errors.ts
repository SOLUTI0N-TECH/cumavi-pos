/**
 * Error codes come from the backend and use the same names as the mobile app's
 * `FailureCode` enum (decision D16), e.g. `permissionDenied`, `slugTaken`.
 * Two codes are produced on the client: `networkError` and `invalidResponse`.
 */
export type ApiErrorCode = string;

export interface ApiErrorInit {
  status: number;
  code: ApiErrorCode;
  message: string;
  details?: Record<string, unknown>;
}

/** Failed call to the API, with the backend's `code` to translate and react to. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode;
  readonly details: Record<string, unknown> | undefined;

  constructor({ status, code, message, details }: ApiErrorInit) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** Field errors of a `validationFailed` response, keyed by field name. */
  get fieldErrors(): Record<string, string> {
    const fields = this.details?.fields;
    if (!fields || typeof fields !== 'object') return {};
    return Object.fromEntries(
      Object.entries(fields as Record<string, unknown>).map(([field, value]) => [
        field,
        Array.isArray(value) ? String(value[0] ?? '') : String(value),
      ]),
    );
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

/** Codes that mean the session is gone and the person must sign in again. */
export const SESSION_ERROR_CODES: readonly ApiErrorCode[] = [
  'unauthenticated',
  'refreshTokenInvalid',
  'refreshTokenReused',
  'userInactive',
];
