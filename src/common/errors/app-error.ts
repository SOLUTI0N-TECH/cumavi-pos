import { HttpException, HttpStatus } from '@nestjs/common';
import type { ErrorCode } from './error-codes';

export interface AppErrorBody {
  code: ErrorCode;
  message: string;
  details?: Record<string, unknown>;
}

/**
 * Error de negocio con un `code` estable que la app traduce. Lanzar siempre
 * este error (o sus atajos) en lugar de las excepciones genéricas de Nest.
 */
export class AppError extends HttpException {
  constructor(
    readonly code: ErrorCode,
    status: HttpStatus,
    message?: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(
      { code, message: message ?? code, details } satisfies AppErrorBody,
      status,
    );
  }
}

export const badRequest = (
  code: ErrorCode,
  message?: string,
  details?: Record<string, unknown>,
) => new AppError(code, HttpStatus.BAD_REQUEST, message, details);

export const unauthorized = (
  code: ErrorCode,
  message?: string,
  details?: Record<string, unknown>,
) => new AppError(code, HttpStatus.UNAUTHORIZED, message, details);

export const forbidden = (
  code: ErrorCode,
  message?: string,
  details?: Record<string, unknown>,
) => new AppError(code, HttpStatus.FORBIDDEN, message, details);

export const notFound = (
  code: ErrorCode,
  message?: string,
  details?: Record<string, unknown>,
) => new AppError(code, HttpStatus.NOT_FOUND, message, details);

export const conflict = (
  code: ErrorCode,
  message?: string,
  details?: Record<string, unknown>,
) => new AppError(code, HttpStatus.CONFLICT, message, details);

export const unprocessable = (
  code: ErrorCode,
  message?: string,
  details?: Record<string, unknown>,
) => new AppError(code, HttpStatus.UNPROCESSABLE_ENTITY, message, details);

export const locked = (
  code: ErrorCode,
  message?: string,
  details?: Record<string, unknown>,
) => new AppError(code, HttpStatus.LOCKED, message, details);

export const serviceUnavailable = (code: ErrorCode, message?: string) =>
  new AppError(code, HttpStatus.SERVICE_UNAVAILABLE, message);
