import { existsSync } from 'node:fs';
import { Global, Module } from '@nestjs/common';
import { ENV, parseEnv } from './env.js';

@Global()
@Module({
  providers: [
    {
      provide: ENV,
      useFactory: () => {
        // Variables that are already set win over the file.
        if (existsSync('.env')) process.loadEnvFile('.env');
        return parseEnv(process.env);
      },
    },
  ],
  exports: [ENV],
})
export class ConfigModule {}
