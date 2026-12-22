export interface Message {
  to: string;
  subject: string;
  text: string;
}

export interface MessageSender {
  /** False when no provider is configured, so the app can hide the sign-in method. */
  readonly available: boolean;
  send(message: Message): Promise<void>;
}

export const EMAIL_SENDER = Symbol('EMAIL_SENDER');
export const SMS_SENDER = Symbol('SMS_SENDER');
