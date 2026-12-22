import { execSync } from 'node:child_process';
import { testEnv } from './test-env.js';

export default function setup() {
  const { pathname } = new URL(testEnv.DATABASE_URL);
  if (!pathname.endsWith('_test')) {
    throw new Error('The test database name must end in _test, because the tests empty it.');
  }
  // Creates the database if it is missing, and proves that the migrations apply.
  execSync('pnpm exec prisma migrate deploy', {
    stdio: ['ignore', 'ignore', 'inherit'],
    env: { ...process.env, DATABASE_URL: testEnv.DATABASE_URL },
  });
}
