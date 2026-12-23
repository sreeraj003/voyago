import { Logger } from '@nestjs/common';
import type { Env } from '../config/env.js';
import type { Message, MessageSender } from './message-sender.js';

/** Development only: prints the message, code included, instead of sending it. */
export class ConsoleSender implements MessageSender {
  readonly available = true;
  private readonly logger = new Logger('NOT SENT, development only');

  constructor(nodeEnv: Env['NODE_ENV']) {
    // parseEnv already rejects this. The second check keeps a refactor there from exposing codes.
    if (nodeEnv === 'production') throw new Error('ConsoleSender cannot run in production');
  }

  async send({ to, text }: Message): Promise<void> {
    this.logger.warn(`To ${to}: ${text}`);
  }
}
