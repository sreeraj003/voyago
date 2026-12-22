import { createHash } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import { ApiError } from '../common/api-error.js';
import { RedisService } from './redis.service.js';

export interface Limit {
  name: string;
  max: number;
  windowSeconds: number;
}

// One script so that a counter can never be left without an expiry.
const CONSUME = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return { count, redis.call('TTL', KEYS[1]) }
`;

/** Fixed-window counters in Redis, shared by every API instance. */
@Injectable()
export class RateLimiter {
  constructor(private readonly redis: RedisService) {}

  /** Fails closed: without Redis there is no protection against guessing, so sign-in is refused. */
  async consume(limit: Limit, subject: string): Promise<void> {
    let count: number;
    let ttl: number;
    try {
      [count, ttl] = (await this.redis.client.eval(
        CONSUME,
        1,
        this.key(limit, subject),
        limit.windowSeconds,
      )) as [number, number];
    } catch {
      throw new ApiError(
        HttpStatus.SERVICE_UNAVAILABLE,
        'SERVICE_UNAVAILABLE',
        'Sign-in is temporarily unavailable. Try again in a minute.',
      );
    }
    if (count > limit.max) {
      const minutes = Math.max(1, Math.ceil(ttl / 60));
      throw new ApiError(
        HttpStatus.TOO_MANY_REQUESTS,
        'RATE_LIMITED',
        `Too many attempts. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`,
        { retryAfterSeconds: ttl },
      );
    }
  }

  async reset(limit: Limit, subject: string): Promise<void> {
    await this.redis.client.del(this.key(limit, subject)).catch(() => undefined);
  }

  /** Subjects can be emails or phone numbers, so only a hash reaches Redis. */
  private key(limit: Limit, subject: string): string {
    return `rate:${limit.name}:${createHash('sha256').update(subject).digest('hex')}`;
  }
}
