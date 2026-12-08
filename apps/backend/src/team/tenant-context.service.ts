import { Inject, Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import Redis from 'ioredis';
import { Repository } from 'typeorm';
import { Business } from '../business/entities/business.entity';
import { forbidden, notFound } from '../common/errors/app-error';
import type { TenantContext } from '../common/tenancy/tenant-context';
import { REDIS } from '../redis/redis.module';
import { Membership } from './entities/membership.entity';

/** Evento para invalidar el cache de contexto (emitir después del commit). */
export const TENANT_INVALIDATE_EVENT = 'tenant.invalidate';

export interface TenantInvalidateEvent {
  businessId: string;
  /** Sin userId: todos los miembros del negocio. */
  userId?: string;
}

interface CachedTenant {
  membershipId: string;
  isOwner: boolean;
  permissions: string[];
  branchIds: string[] | 'all';
  businessStatus: Business['status'];
}

const CACHE_TTL_SECONDS = 60;
const cacheKey = (userId: string, businessId: string) =>
  `tenant:${userId}:${businessId}`;

/**
 * Arma el `TenantContext` (membresía, permisos del rol, sucursales) de un
 * usuario en un negocio. Cache de 60 s en Redis, invalidado por eventos
 * cuando cambia la membresía, el rol o el estado del negocio. Si Redis no
 * responde se consulta siempre la base.
 */
@Injectable()
export class TenantContextService {
  private readonly logger = new Logger(TenantContextService.name);

  constructor(
    @InjectRepository(Business)
    private readonly businesses: Repository<Business>,
    @InjectRepository(Membership)
    private readonly memberships: Repository<Membership>,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async resolve(userId: string, businessId: string): Promise<TenantContext> {
    const cached =
      (await this.readCache(userId, businessId)) ??
      (await this.load(userId, businessId));

    if (cached.businessStatus !== 'active') {
      throw forbidden('businessSuspended', 'Business is not active', {
        status: cached.businessStatus,
      });
    }

    return {
      userId,
      businessId,
      membershipId: cached.membershipId,
      isOwner: cached.isOwner,
      permissions: new Set(cached.permissions),
      branchIds: cached.branchIds === 'all' ? 'all' : new Set(cached.branchIds),
    };
  }

  private async load(
    userId: string,
    businessId: string,
  ): Promise<CachedTenant> {
    const business = await this.businesses.findOne({
      where: { id: businessId },
      select: { id: true, status: true },
    });
    if (!business) {
      throw notFound('businessNotFound', 'Business not found');
    }

    const membership = await this.memberships.findOne({
      where: { business_id: businessId, user_id: userId, status: 'active' },
      relations: { role: { role_permissions: true }, branches: true },
    });
    if (!membership) {
      throw forbidden('notAMember', 'You are not a member of this business');
    }

    const value: CachedTenant = {
      membershipId: membership.id,
      isOwner: membership.is_owner,
      permissions: membership.role.role_permissions.map(
        (rp) => rp.permission_key,
      ),
      branchIds:
        membership.is_owner || membership.all_branches
          ? 'all'
          : membership.branches.map((mb) => mb.branch_id),
      businessStatus: business.status,
    };
    await this.writeCache(userId, businessId, value);
    return value;
  }

  @OnEvent(TENANT_INVALIDATE_EVENT)
  async invalidate(event: TenantInvalidateEvent): Promise<void> {
    try {
      if (event.userId) {
        await this.redis.del(cacheKey(event.userId, event.businessId));
        return;
      }
      let cursor = '0';
      do {
        const [next, keys] = await this.redis.scan(
          cursor,
          'MATCH',
          `tenant:*:${event.businessId}`,
          'COUNT',
          200,
        );
        if (keys.length) await this.redis.del(...keys);
        cursor = next;
      } while (cursor !== '0');
    } catch (error) {
      this.logger.warn(
        `Cache invalidation failed: ${(error as Error).message}`,
      );
    }
  }

  private async readCache(
    userId: string,
    businessId: string,
  ): Promise<CachedTenant | null> {
    try {
      const raw = await this.redis.get(cacheKey(userId, businessId));
      return raw ? (JSON.parse(raw) as CachedTenant) : null;
    } catch {
      return null;
    }
  }

  private async writeCache(
    userId: string,
    businessId: string,
    value: CachedTenant,
  ): Promise<void> {
    try {
      await this.redis.set(
        cacheKey(userId, businessId),
        JSON.stringify(value),
        'EX',
        CACHE_TTL_SECONDS,
      );
    } catch {
      // sin cache
    }
  }
}
