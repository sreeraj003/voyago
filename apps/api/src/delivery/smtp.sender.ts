import { createTransport, type Transporter } from 'nodemailer';
import type { Message, MessageSender } from './message-sender.js';

export class SmtpSender implements MessageSender {
  readonly available = true;
  private readonly transport: Transporter;

  constructor(
    url: string,
    private readonly from: string,
  ) {
    this.transport = createTransport(url);
  }

  async send(message: Message): Promise<void> {
    await this.transport.sendMail({ from: this.from, ...message });
  }
}
