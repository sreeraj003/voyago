import type { MessageSender } from './message-sender.js';

export class UnavailableSender implements MessageSender {
  readonly available = false;

  async send(): Promise<void> {
    throw new Error('No provider is configured for this channel');
  }
}
