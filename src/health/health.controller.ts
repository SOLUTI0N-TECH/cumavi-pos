import { Controller, Get, HttpStatus, Inject } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import Redis from 'ioredis';
import { DataSource } from 'typeorm';
import { AppError } from '../common/errors/app-error';
import { Public } from '../common/tenancy/tenancy.decorators';
import { REDIS } from '../redis/redis.module';

@ApiTags('health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  @Get()
  @Public()
  @SkipThrottle()
  async check() {
    const [database, redis] = await Promise.all([
      this.dataSource
        .query('SELECT 1')
        .then(() => 'ok')
        .catch(() => 'down'),
      this.redis
        .ping()
        .then(() => 'ok')
        .catch(() => 'down'),
    ]);
    if (database !== 'ok') {
      throw new AppError(
        'unexpected',
        HttpStatus.SERVICE_UNAVAILABLE,
        'Database unavailable',
        {
          database,
          redis,
        },
      );
    }
    // Redis caído degrada el cache pero la API sigue funcionando.
    return { status: 'ok', database, redis };
  }
}
