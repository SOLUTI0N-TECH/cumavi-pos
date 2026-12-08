import { forbidden } from '../errors/app-error';

/** Usuario autenticado (lo pone `JwtAuthGuard` en `req.user`). */
export interface AuthUser {
  id: string;
  /** Familia de refresh tokens de esta sesión. */
  sessionId: string;
}

/**
 * Contexto del negocio y la sucursal activos, armado por `TenantGuard` y
 * `BranchGuard` a partir de los headers `x-business-id` y `x-branch-id`.
 * Los servicios lo reciben explícito y filtran toda consulta por
 * `businessId` (y `branchId` cuando corresponde).
 */
export interface TenantContext {
  userId: string;
  businessId: string;
  membershipId: string;
  isOwner: boolean;
  permissions: ReadonlySet<string>;
  /** Sucursales permitidas, o `'all'`. */
  branchIds: ReadonlySet<string> | 'all';
  /** Sucursal activa (solo en rutas `@BranchScoped()`). */
  branchId?: string;
}

export const BUSINESS_HEADER = 'x-business-id';
export const BRANCH_HEADER = 'x-branch-id';
export const IDEMPOTENCY_HEADER = 'idempotency-key';

export function can(ctx: TenantContext, permission: string): boolean {
  return ctx.isOwner || ctx.permissions.has(permission);
}

export function canAccessBranch(ctx: TenantContext, branchId: string): boolean {
  return ctx.branchIds === 'all' || ctx.branchIds.has(branchId);
}

/** Para sucursales que llegan en el body o la query (no en el header). */
export function assertBranch(ctx: TenantContext, branchId: string): void {
  if (!canAccessBranch(ctx, branchId)) {
    throw forbidden('branchForbidden', 'Branch not allowed', { branchId });
  }
}

export function assertPermission(ctx: TenantContext, permission: string): void {
  if (!can(ctx, permission)) {
    throw forbidden('permissionDenied', 'Permission denied', { permission });
  }
}

/** Sucursal activa obligatoria (la garantiza `@BranchScoped()`). */
export function activeBranch(ctx: TenantContext): string {
  if (!ctx.branchId) {
    throw forbidden('branchRequired', 'x-branch-id header is required');
  }
  return ctx.branchId;
}
