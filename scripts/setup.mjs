// Creates apps/api/.env from the example, with fresh random secrets. Never overwrites an existing file.
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const target = new URL('../apps/api/.env', import.meta.url);
if (existsSync(target)) {
  console.log('apps/api/.env already exists, so it was left alone.');
} else {
  const example = readFileSync(new URL('../apps/api/.env.example', import.meta.url), 'utf8');
  writeFileSync(
    target,
    example.replaceAll('replace-with-a-random-secret', () => randomBytes(32).toString('base64url')),
  );
  console.log('Created apps/api/.env with new random secrets.');
}
