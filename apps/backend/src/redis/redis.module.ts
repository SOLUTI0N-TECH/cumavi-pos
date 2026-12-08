import {
  Global,
  Inject,
  Injectable,
  Logger,
  Module,
  OnApplicationShutdown,
} from '@nestjs/common';
import Redis from 'ioredis';
import { envs } from '../config/envs.config';

export const REDIS = Symbol('REDIS');

@Injectable()
class RedisShutdown implements OnApplicationShutdown {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async onApplicationShutdown() {
    await this.redis.quit().catch(() => undefined);
  }
}

/**
 * Cliente Redis compartido (cache de permisos, rate limit, colas después).
 * Si Redis no responde, quien lo use debe seguir funcionando sin cache.
 */
@Global()
@Module({
  providers: [
    {
      provide: REDIS,
      useFactory: () => {
        const logger = new Logger('Redis');
        const client = new Redis({
          host: envs.REDIS_HOST,
          port: envs.REDIS_PORT,
          maxRetriesPerRequest: 1,
          enableOfflineQueue: false,
        });
        client.on('error', (error) => logger.warn(error.message));
        return client;
      },
    },
    RedisShutdown,
  ],
  exports: [REDIS],
})
export class RedisModule {}
