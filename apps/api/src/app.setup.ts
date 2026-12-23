import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { ApiExceptionFilter } from './common/exception.filter.js';
import { ENV, type Env } from './config/env.js';

/** Shared by the server and the tests, so both run with the same behaviour. */
export function configureApp(app: NestExpressApplication): Env {
  const env = app.get<Env>(ENV);
  app.set('trust proxy', env.TRUST_PROXY_HOPS);
  app.use(helmet());
  app.enableCors({
    origin: env.CORS_ORIGINS,
    exposedHeaders: ['Retry-After', 'X-Request-Id'],
  });
  app.setGlobalPrefix('api/v1');
  app.useGlobalFilters(new ApiExceptionFilter());
  app.enableShutdownHooks();

  if (env.NODE_ENV !== 'production') {
    const config = new DocumentBuilder().setTitle('Voyago API').setVersion('1').addBearerAuth();
    SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, config.build()));
  }
  return env;
}
