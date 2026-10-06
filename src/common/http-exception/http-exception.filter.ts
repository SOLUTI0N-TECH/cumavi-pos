import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { FastifyReply, FastifyRequest } from 'fastify';
import { QueryFailedError } from 'typeorm';
import { AppError } from '../errors/app-error';
import { CONSTRAINT_ERRORS } from '../errors/constraint-codes';
import type { ErrorCode } from '../errors/error-codes';

export interface ErrorResponseBody {
  ok: false;
  statusCode: number;
  code: ErrorCode;
  message: string | string[];
  details?: Record<string, unknown>;
  path: string;
}

interface NormalizedError {
  status: number;
  code: ErrorCode;
  message: string | string[];
  details?: Record<string, unknown>;
}

const STATUS_CODES: Partial<Record<number, ErrorCode>> = {
  [HttpStatus.BAD_REQUEST]: 'validationFailed',
  [HttpStatus.UNAUTHORIZED]: 'unauthenticated',
  [HttpStatus.FORBIDDEN]: 'permissionDenied',
  [HttpStatus.NOT_FOUND]: 'notFound',
  [HttpStatus.CONFLICT]: 'conflict',
  [HttpStatus.PAYLOAD_TOO_LARGE]: 'fileTooLarge',
  [HttpStatus.UNPROCESSABLE_ENTITY]: 'validationFailed',
  [HttpStatus.TOO_MANY_REQUESTS]: 'tooManyRequests',
};

/** Convierte cualquier excepción en `{status, code, message, details}`. */
export function normalizeError(exception: unknown): NormalizedError {
  if (exception instanceof AppError) {
    const body = exception.getResponse() as {
      message: string;
      details?: Record<string, unknown>;
    };
    return {
      status: exception.getStatus(),
      code: exception.code,
      message: body.message,
      details: body.details,
    };
  }

  if (exception instanceof ThrottlerException) {
    return {
      status: HttpStatus.TOO_MANY_REQUESTS,
      code: 'tooManyRequests',
      message: 'Too many requests',
    };
  }

  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const response = exception.getResponse();
    const message =
      typeof response === 'string'
        ? response
        : ((response as { message?: string | string[] }).message ??
          exception.message);
    return {
      status,
      code: STATUS_CODES[status] ?? 'unexpected',
      message,
    };
  }

  if (exception instanceof QueryFailedError) {
    const driverError = (
      exception as QueryFailedError & {
        driverError?: { code?: string; constraint?: string };
      }
    ).driverError;
    const pgCode = driverError?.code;
    const constraint = driverError?.constraint;

    if ((pgCode === '23505' || pgCode === '23514') && constraint) {
      const mapped = CONSTRAINT_ERRORS[constraint];
      if (mapped) {
        return {
          status: mapped.status,
          code: mapped.code,
          message: mapped.code,
          details: { constraint },
        };
      }
      return {
        status: HttpStatus.CONFLICT,
        code: 'conflict',
        message: 'conflict',
        details: { constraint },
      };
    }

    // uuid o tipo inválido en un parámetro
    if (pgCode === '22P02') {
      return {
        status: HttpStatus.UNPROCESSABLE_ENTITY,
        code: 'validationFailed',
        message: 'Invalid identifier',
      };
    }
  }

  return {
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    code: 'unexpected',
    message: 'Internal server error',
  };
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<FastifyReply>();
    const request = ctx.getRequest<FastifyRequest>();

    const error = normalizeError(exception);

    if (error.status >= 500) {
      this.logger.error(exception);
    }

    const body: ErrorResponseBody = {
      ok: false,
      statusCode: error.status,
      code: error.code,
      message: error.message,
      ...(error.details && { details: error.details }),
      path: request.url,
    };

    if (response.raw) {
      // pino lo registra como `errorDetails`
      (response.raw as { customError?: unknown }).customError =
        exception instanceof HttpException
          ? exception.getResponse()
          : exception;
    }

    response.status(error.status).send(body);
  }
}
