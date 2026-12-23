import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { AuthModule } from './auth/auth.module.js';
import { ConfigModule } from './config/config.module.js';
import { ENV, type Env } from './config/env.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthController } from './health/health.controller.js';
import { RedisModule } from './redis/redis.module.js';

@Module({
  imports: [
    ConfigModule,
    LoggerModule.forRootAsync({
      inject: [ENV],
      useFactory: (env: Env) => ({
        pinoHttp: {
          level: env.NODE_ENV === 'test' ? 'silent' : 'info',
          genReqId: (_: IncomingMessage, response: ServerResponse) => {
            const id = randomUUID();
            response.setHeader('X-Request-Id', id);
            return id;
          },
          // Bodies and headers carry passwords, codes and tokens, so neither is logged.
          serializers: {
            req: (r: { id: string; method: string; url: string }) => ({
              id: r.id,
              method: r.method,
              url: r.url.split('?')[0],
            }),
            res: (r: { statusCode: number }) => ({ statusCode: r.statusCode }),
          },
        },
      }),
    }),
    DatabaseModule,
    RedisModule,
    AuthModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
