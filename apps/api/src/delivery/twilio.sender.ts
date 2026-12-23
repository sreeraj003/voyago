import type { Message, MessageSender } from './message-sender.js';

export interface TwilioConfig {
  accountSid: string;
  authToken: string;
  from: string;
}

export class TwilioSender implements MessageSender {
  readonly available = true;

  constructor(
    private readonly config: TwilioConfig,
    private readonly baseUrl = 'https://api.twilio.com',
  ) {}

  async send({ to, text }: Message): Promise<void> {
    const { accountSid, authToken, from } = this.config;
    const response = await fetch(
      `${this.baseUrl}/2010-04-01/Accounts/${encodeURIComponent(accountSid)}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString('base64')}`,
        },
        body: new URLSearchParams({ To: to, From: from, Body: text }),
        signal: AbortSignal.timeout(10_000),
      },
    );
    // Twilio's error body can repeat the phone number, so only its status is kept.
    if (!response.ok) throw new Error(`Twilio responded with ${response.status}`);
  }
}
