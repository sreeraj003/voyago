import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseEnv } from '../src/config/env.js';
import { ConsoleSender } from '../src/delivery/console.sender.js';
import { TwilioSender } from '../src/delivery/twilio.sender.js';
import { type Harness, startApp } from './harness.js';
import { testEnv } from './test-env.js';

describe('app', () => {
  let h: Harness;
  beforeAll(async () => {
    h = await startApp();
  });
  afterAll(() => h.app.close());

  it('is healthy and ready', async () => {
    await h.get('/health').expect(200, { status: 'ok' });
    await h.get('/health/ready').expect(200, { status: 'ok', database: 'up', redis: 'up' });
  });

  it('uses one error shape, with a request id and no internals', async () => {
    const missing = await h.get('/nope');
    expect(missing.status).toBe(404);
    expect(missing.body.error).toMatchObject({ code: 'NOT_FOUND' });
    expect(missing.body.error.requestId).toBe(missing.headers['x-request-id']);

    const broken = await request(h.app.getHttpServer())
      .post('/api/v1/auth/login/email')
      .set('Content-Type', 'application/json')
      .send('{"email":');
    expect(broken.status).toBe(400);
    expect(broken.body.error.message).toBe('The request could not be read.');
  });

  it('documents every sign-in route', async () => {
    const { body } = await request(h.app.getHttpServer()).get('/api/docs-json').expect(200);
    const signup = body.paths['/api/v1/auth/signup/email'].post;
    const schema = signup.requestBody.content['application/json'].schema;
    expect(schema.required).toEqual(['fullName', 'username', 'email', 'password']);
  });

  it('allows only configured browser origins', async () => {
    const from = (origin: string) =>
      request(h.app.getHttpServer()).get('/api/v1/health').set('Origin', origin);
    const allowed = await from('http://localhost:8081');
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:8081');
    const refused = await from('https://evil.example');
    expect(refused.headers['access-control-allow-origin']).toBeUndefined();
  });
});

describe('environment', () => {
  const production = {
    ...testEnv,
    NODE_ENV: 'production',
    CORS_ORIGINS: 'https://voyago.example',
    EMAIL_PROVIDER: 'smtp',
    SMTP_URL: 'smtps://smtp.example.com',
    SMS_PROVIDER: 'none',
  };

  it('accepts a complete production setup', () => {
    expect(parseEnv(production).NODE_ENV).toBe('production');
  });

  it.each([
    ['console email', { EMAIL_PROVIDER: 'console' }],
    ['console SMS', { SMS_PROVIDER: 'console' }],
    ['plain http origins', { CORS_ORIGINS: 'http://voyago.example' }],
    ['a placeholder secret', { JWT_ACCESS_SECRET: 'replace-with-a-random-secret-and-more' }],
    ['a half-configured provider', { SMS_PROVIDER: 'twilio' }],
    ['a missing NODE_ENV', { NODE_ENV: undefined }],
  ])('refuses %s', (_, change) => {
    expect(() => parseEnv({ ...production, ...change })).toThrow('Invalid environment');
  });

  it('keeps the console sender out of production by itself too', () => {
    expect(() => new ConsoleSender('production')).toThrow();
  });
});

describe('Twilio sender', () => {
  it('posts the message, and throws when Twilio refuses it', async () => {
    let status = 201;
    const seen: { url?: string; auth?: string; body: string }[] = [];
    const server = createServer((req, res) => {
      let body = '';
      req.on('data', (chunk) => (body += chunk));
      req.on('end', () => {
        seen.push({ url: req.url, auth: req.headers.authorization, body });
        res.writeHead(status).end('{}');
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    try {
      const { port } = server.address() as AddressInfo;
      const sender = new TwilioSender(
        { accountSid: 'AC1', authToken: 'secret', from: '+15550000000' },
        `http://127.0.0.1:${port}`,
      );
      const message = { to: '+919845012345', subject: '', text: 'hello' };
      await sender.send(message);
      expect(seen[0]?.url).toBe('/2010-04-01/Accounts/AC1/Messages.json');
      expect(seen[0]?.auth).toBe(`Basic ${Buffer.from('AC1:secret').toString('base64')}`);
      expect(Object.fromEntries(new URLSearchParams(seen[0]?.body))).toEqual({
        To: '+919845012345',
        From: '+15550000000',
        Body: 'hello',
      });
      status = 400;
      await expect(sender.send(message)).rejects.toThrow('Twilio responded with 400');
    } finally {
      server.close();
    }
  });
});
