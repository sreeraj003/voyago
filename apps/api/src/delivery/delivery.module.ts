import { Module } from '@nestjs/common';
import { ENV, type Env } from '../config/env.js';
import { ConsoleSender } from './console.sender.js';
import { EMAIL_SENDER, type MessageSender, SMS_SENDER } from './message-sender.js';
import { SmtpSender } from './smtp.sender.js';
import { TwilioSender } from './twilio.sender.js';
import { UnavailableSender } from './unavailable.sender.js';

// parseEnv guarantees that the settings of the chosen provider are present.
function createEmailSender(env: Env): MessageSender {
  return env.EMAIL_PROVIDER === 'smtp'
    ? new SmtpSender(env.SMTP_URL!, env.EMAIL_FROM)
    : new ConsoleSender(env.NODE_ENV);
}

function createSmsSender(env: Env): MessageSender {
  switch (env.SMS_PROVIDER) {
    case 'twilio':
      return new TwilioSender({
        accountSid: env.TWILIO_ACCOUNT_SID!,
        authToken: env.TWILIO_AUTH_TOKEN!,
        from: env.TWILIO_FROM!,
      });
    case 'console':
      return new ConsoleSender(env.NODE_ENV);
    case 'none':
      return new UnavailableSender();
  }
}

@Module({
  providers: [
    { provide: EMAIL_SENDER, inject: [ENV], useFactory: createEmailSender },
    { provide: SMS_SENDER, inject: [ENV], useFactory: createSmsSender },
  ],
  exports: [EMAIL_SENDER, SMS_SENDER],
})
export class DeliveryModule {}
