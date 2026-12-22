import 'reflect-metadata';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import type { Challenge, Session } from '@voyago/shared';
import request from 'supertest';
import { expect } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { PrismaService } from '../src/database/prisma.service.js';
import {
  EMAIL_SENDER,
  type Message,
  type MessageSender,
  SMS_SENDER,
} from '../src/delivery/message-sender.js';
import { RedisService } from '../src/redis/redis.service.js';
import { testEnv } from './test-env.js';

/** Keeps messages in memory so that tests can read the codes. */
export class Outbox implements MessageSender {
  available = true;
  failing = false;
  readonly messages: Message[] = [];

  async send(message: Message) {
    if (this.failing) throw new Error('provider is down');
    this.messages.push(message);
  }

  lastCode(): string {
    const code = /^\d{6}/.exec(this.messages.at(-1)?.text ?? '')?.[0];
    if (!code) throw new Error('The last message holds no code');
    return code;
  }
}

export const PASSWORD = 'nandi-hills-at-dawn';
export const asha = {
  fullName: 'Asha Rao',
  username: 'asha_rides',
  email: 'asha@example.com',
  password: PASSWORD,
};

export async function startApp() {
  Object.assign(process.env, testEnv);
  const email = new Outbox();
  const sms = new Outbox();
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(EMAIL_SENDER)
    .useValue(email)
    .overrideProvider(SMS_SENDER)
    .useValue(sms)
    .compile();
  const app = module.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app);
  await app.init();

  const prisma = app.get(PrismaService);
  const redis = app.get(RedisService).client;
  const post = (path: string, body: object) =>
    request(app.getHttpServer()).post(`/api/v1${path}`).send(body);
  const get = (path: string, token?: string) => {
    const call = request(app.getHttpServer()).get(`/api/v1${path}`);
    return token ? call.set('Authorization', `Bearer ${token}`) : call;
  };

  return {
    app,
    prisma,
    redis,
    email,
    sms,
    post,
    get,
    async reset() {
      await prisma.$executeRaw`TRUNCATE users, auth_challenges CASCADE`;
      await redis.flushdb();
      for (const outbox of [email, sms]) {
        outbox.messages.length = 0;
        outbox.available = true;
        outbox.failing = false;
      }
    },
    async signUp(details = asha): Promise<Session> {
      const started = await post('/auth/signup/email', details).expect(202);
      const { challengeId } = started.body as Challenge;
      const verified = await post('/auth/verify', { challengeId, code: email.lastCode() });
      expect(verified.status).toBe(200);
      return verified.body as Session;
    },
  };
}

export type Harness = Awaited<ReturnType<typeof startApp>>;

/** A code that is certainly not the given one. */
export const wrong = (code: string) => (code === '000000' ? '000001' : '000000');
