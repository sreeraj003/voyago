import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from '../auth/auth.guard.js';
import { PrismaService } from '../database/prisma.service.js';
import { RedisService } from '../redis/redis.service.js';

@ApiTags('Health')
@Public()
@Controller('health')
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  /** The process is up. */
  @Get()
  live() {
    return { status: 'ok' };
  }

  /** The process can reach what it depends on. */
  @Get('ready')
  async ready(@Res({ passthrough: true }) response: Response) {
    const up = (check: Promise<unknown>) =>
      check.then(
        () => 'up' as const,
        () => 'down' as const,
      );
    const [database, redis] = await Promise.all([
      up(this.prisma.$queryRaw`SELECT 1`),
      up(this.redis.client.ping()),
    ]);
    const ready = database === 'up' && redis === 'up';
    if (!ready) response.status(HttpStatus.SERVICE_UNAVAILABLE);
    return { status: ready ? 'ok' : 'unavailable', database, redis };
  }
}
