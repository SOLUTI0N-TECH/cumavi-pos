// Client of the CUMAVI API for the web apps (business panel, superadmin and,
// from B7 on, the store). Server-only helpers live in `@cumavi-pos/api-client/server`.

export {
  type ApiClient,
  type ApiClientOptions,
  type ApiContext,
  buildUrl,
  createApiClient,
  type QueryValue,
  type RequestOptions,
  withContext,
} from './client';
export {
  BUSINESS_STATUSES,
  BUSINESS_TYPES,
  type BusinessType,
  type Department,
  DEPARTMENTS,
} from './catalogs';
export { type ApiFailure, type ApiSuccess, type CursorPage, type Page, unwrapEnvelope } from './envelope';
export { ApiError, type ApiErrorCode, isApiError, SESSION_ERROR_CODES } from './errors';
export { uuidv7 } from './ids';
export { jwtExpiresAt } from './jwt';
export {
  createRenewalCoordinator,
  type RenewalCoordinator,
  type RenewalCoordinatorOptions,
} from './renewal';
export type * from './session-types';
