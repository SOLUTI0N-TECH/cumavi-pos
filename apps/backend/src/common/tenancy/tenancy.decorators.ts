import {
  applyDecorators,
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import { ApiBearerAuth, ApiHeader } from '@nestjs/swagger';
import { unauthorized } from '../errors/app-error';
import type { AppRequest } from './app-request';
import {
  AuthUser,
  BRANCH_HEADER,
  BUSINESS_HEADER,
  IDEMPOTENCY_HEADER,
  TenantContext,
} from './tenant-context';

export const IS_PUBLIC_KEY = 'tenancy:isPublic';
export const BUSINESS_SCOPED_KEY = 'tenancy:businessScoped';
export const BRANCH_SCOPED_KEY = 'tenancy:branchScoped';
export const REQUIRED_PERMISSIONS_KEY = 'tenancy:requiredPermissions';

export interface RequiredPermissions {
  mode: 'all' | 'any';
  permissions: string[];
}

/** Ruta sin autenticación (los guards globales la dejan pasar). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Ruta de negocio: exige `x-business-id` y una membresía activa. */
export const BusinessScoped = () =>
  applyDecorators(
    SetMetadata(BUSINESS_SCOPED_KEY, true),
    ApiBearerAuth(),
    ApiHeader({ name: BUSINESS_HEADER, required: true }),
  );

/** Ruta de sucursal: además exige `x-branch-id` permitida. */
export const BranchScoped = () =>
  applyDecorators(
    SetMetadata(BUSINESS_SCOPED_KEY, true),
    SetMetadata(BRANCH_SCOPED_KEY, true),
    ApiBearerAuth(),
    ApiHeader({ name: BUSINESS_HEADER, required: true }),
    ApiHeader({ name: BRANCH_HEADER, required: true }),
  );

/** Exige todos los permisos (el dueño siempre pasa). */
export const RequirePermission = (...permissions: string[]) =>
  SetMetadata(REQUIRED_PERMISSIONS_KEY, {
    mode: 'all',
    permissions,
  } satisfies RequiredPermissions);

/** Exige al menos uno de los permisos. */
export const RequireAnyPermission = (...permissions: string[]) =>
  SetMetadata(REQUIRED_PERMISSIONS_KEY, {
    mode: 'any',
    permissions,
  } satisfies RequiredPermissions);

/** Documenta el header `Idempotency-Key` en Swagger. */
export const Idempotent = () =>
  ApiHeader({
    name: IDEMPOTENCY_HEADER,
    required: false,
    description:
      'Clave única por operación; reintentos devuelven la misma respuesta',
  });

/** `TenantContext` de la petición (rutas `@BusinessScoped()`). */
export const Ctx = createParamDecorator(
  (_data: unknown, context: ExecutionContext): TenantContext => {
    const request = context.switchToHttp().getRequest<AppRequest>();
    if (!request.tenant) {
      throw new Error('TenantContext missing: is the route @BusinessScoped()?');
    }
    return request.tenant;
  },
);

/** Usuario autenticado. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthUser => {
    const request = context.switchToHttp().getRequest<AppRequest>();
    if (!request.user) {
      throw unauthorized('unauthenticated');
    }
    return request.user;
  },
);

/** Valor del header `Idempotency-Key` (o `undefined`). */
export const IdempotencyKey = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string | undefined => {
    const request = context.switchToHttp().getRequest<AppRequest>();
    const value = request.headers[IDEMPOTENCY_HEADER];
    return typeof value === 'string' && value.trim() ? value.trim() : undefined;
  },
);
