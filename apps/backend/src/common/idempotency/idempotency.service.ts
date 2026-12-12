import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash } from 'crypto';
import { Repository } from 'typeorm';
import { Transactional } from 'typeorm-transactional';
import { conflict, unprocessable } from '../errors/app-error';
import { IdempotencyKey } from './idempotency-key.entity';

export interface IdempotentRequest {
  userId: string;
  /** Header `Idempotency-Key`; sin clave la operación corre normal. */
  key?: string;
  method: string;
  path: string;
  body: unknown;
}

const TTL_HOURS = 72;
const MAX_KEY_LENGTH = 255;

/** JSON con claves ordenadas: dos bodies iguales dan el mismo hash. */
function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value) ?? 'null';
  }
  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(',')}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`;
}

export function hashRequest(method: string, path: string, body: unknown) {
  return createHash('sha256')
    .update(`${method.toUpperCase()} ${path}\n${stableStringify(body)}`)
    .digest('hex');
}

@Injectable()
export class IdempotencyService {
  constructor(
    @InjectRepository(IdempotencyKey)
    private readonly keys: Repository<IdempotencyKey>,
  ) {}

  /**
   * Ejecuta `handler` una sola vez por (usuario, clave). La clave y la
   * respuesta se guardan en la misma transacción que la escritura del
   * negocio: si algo falla, no queda nada y el cliente puede reintentar.
   *
   * - Misma clave y mismo body → devuelve la respuesta guardada.
   * - Misma clave con otro body → 422 `idempotencyKeyReused`.
   * - Una petición en curso con la misma clave bloquea a la segunda en el
   *   INSERT hasta que la primera termina (Postgres espera la fila).
   */
  @Transactional()
  async run<T>(
    request: IdempotentRequest,
    handler: () => Promise<T>,
    resourceIdOf?: (result: T) => string | undefined,
  ): Promise<T> {
    if (!request.key) {
      return handler();
    }
    if (request.key.length > MAX_KEY_LENGTH) {
      throw unprocessable('validationFailed', 'Idempotency-Key too long');
    }

    const requestHash = hashRequest(request.method, request.path, request.body);

    const inserted = await this.keys
      .createQueryBuilder()
      .insert()
      .into(IdempotencyKey)
      .values({
        user_id: request.userId,
        key: request.key,
        method: request.method.toUpperCase(),
        path: request.path.slice(0, 500),
        request_hash: requestHash,
        status: 'in_progress',
        expires_at: () => `now() + interval '${TTL_HOURS} hours'`,
      })
      .orIgnore()
      .returning(['key'])
      .execute();

    if ((inserted.raw as unknown[]).length === 0) {
      const existing = await this.keys
        .createQueryBuilder('k')
        .setLock('pessimistic_write')
        .where('k.user_id = :userId AND k.key = :key', {
          userId: request.userId,
          key: request.key,
        })
        .addSelect('k.expires_at < now()', 'expired')
        .getRawAndEntities();
      const row = existing.entities[0];
      const expired =
        (existing.raw as Array<{ expired?: boolean }>)[0]?.expired === true;

      if (row && !expired) {
        if (row.request_hash !== requestHash) {
          throw unprocessable(
            'idempotencyKeyReused',
            'Idempotency-Key already used with a different request',
          );
        }
        if (row.status === 'in_progress') {
          throw conflict('requestInProgress', 'Request still in progress');
        }
        // Completada: la misma respuesta de la primera vez.
        return row.response_body as T;
      }

      // Vencida: se reutiliza la fila para esta nueva petición.
      await this.keys
        .createQueryBuilder()
        .update(IdempotencyKey)
        .set({
          method: request.method.toUpperCase(),
          path: request.path.slice(0, 500),
          request_hash: requestHash,
          status: 'in_progress',
          response_body: () => 'NULL',
          resource_id: null,
          expires_at: () => `now() + interval '${TTL_HOURS} hours'`,
        })
        .where('user_id = :userId AND key = :key', {
          userId: request.userId,
          key: request.key,
        })
        .execute();
    }

    const result = await handler();

    await this.keys.update(
      { user_id: request.userId, key: request.key },
      {
        status: 'completed',
        response_body: (result ?? null) as object,
        resource_id: resourceIdOf?.(result) ?? null,
      },
    );

    return result;
  }

  /** Borra claves vencidas (llamar periódicamente). */
  async purgeExpired(): Promise<number> {
    const result = await this.keys
      .createQueryBuilder()
      .delete()
      .where('expires_at < now()')
      .execute();
    return result.affected ?? 0;
  }
}
