/** Tests use their own database and Redis number, so they never touch development data. */
export const testEnv = {
  NODE_ENV: 'test',
  DATABASE_URL:
    process.env.TEST_DATABASE_URL ?? 'postgresql://voyago:voyago@localhost:5432/voyago_test',
  REDIS_URL: process.env.TEST_REDIS_URL ?? 'redis://localhost:6379/15',
  CORS_ORIGINS: 'http://localhost:8081',
  JWT_ACCESS_SECRET: 'test-only-jwt-secret-test-only-jwt-secret',
  CODE_PEPPER: 'test-only-code-pepper-test-only-code-pepper',
  EMAIL_PROVIDER: 'console',
  EMAIL_FROM: 'Voyago <no-reply@example.com>',
  SMS_PROVIDER: 'console',
};
