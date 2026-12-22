import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { type Challenge, CODE_LENGTH } from '@voyago/shared';
import { ApiError } from '../common/api-error.js';
import { ENV, type Env } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import { EMAIL_SENDER, type MessageSender, SMS_SENDER } from '../delivery/message-sender.js';
import type { AuthChallenge, Prisma } from '../generated/prisma/client.js';
import { type Limit, RateLimiter } from '../redis/rate-limiter.js';

const CODE_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const PER_DESTINATION: Limit = { name: 'code-destination', max: 5, windowSeconds: 3600 };

type NewChallenge = Pick<
  Prisma.AuthChallengeCreateInput,
  'purpose' | 'channel' | 'destination' | 'fullName' | 'username' | 'passwordHash'
>;

export const invalidCode = () =>
  new ApiError(
    HttpStatus.BAD_REQUEST,
    'INVALID_CODE',
    'That code is wrong or has expired. Check it, or ask for a new one.',
  );

/** Sends one-time codes and checks them. Never tells the caller whether an account exists. */
@Injectable()
export class ChallengeService {
  private readonly logger = new Logger(ChallengeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly limiter: RateLimiter,
    @Inject(ENV) private readonly env: Env,
    @Inject(EMAIL_SENDER) private readonly email: MessageSender,
    @Inject(SMS_SENDER) private readonly sms: MessageSender,
  ) {}

  get methods() {
    return { email: this.email.available, phone: this.sms.available };
  }

  async create(input: NewChallenge): Promise<Challenge> {
    if (!this.senderFor(input.channel).available) {
      throw new ApiError(
        HttpStatus.SERVICE_UNAVAILABLE,
        'METHOD_UNAVAILABLE',
        'This way of signing in isn’t available right now.',
      );
    }
    await this.limiter.consume(PER_DESTINATION, input.destination);
    // Finished rows hold contact details, so they are not kept.
    await this.prisma.authChallenge.deleteMany({ where: { expiresAt: { lt: new Date() } } });

    const challenge = await this.prisma.authChallenge.create({
      data: { ...input, codeHash: '', expiresAt: new Date() },
    });
    return this.issueCode(challenge);
  }

  async resend(challengeId: string): Promise<Challenge> {
    const challenge = await this.prisma.authChallenge.findUnique({
      where: { id: challengeId, consumedAt: null },
    });
    if (!challenge) throw invalidCode();
    await this.limiter.consume(PER_DESTINATION, challenge.destination);
    return this.issueCode(challenge);
  }

  /**
   * Checks a code without using it up. Call `consume` in the transaction that acts on it, so a
   * failure there leaves the code usable.
   */
  async verify(
    challengeId: string,
    code: string,
    purposes: AuthChallenge['purpose'][],
  ): Promise<AuthChallenge> {
    // Counting the attempt first, in one conditional update, means parallel guesses can't exceed the cap.
    const { count } = await this.prisma.authChallenge.updateMany({
      where: {
        id: challengeId,
        purpose: { in: purposes },
        consumedAt: null,
        expiresAt: { gt: new Date() },
        attempts: { lt: MAX_ATTEMPTS },
      },
      data: { attempts: { increment: 1 } },
    });
    const challenge =
      count === 1
        ? await this.prisma.authChallenge.findUnique({ where: { id: challengeId } })
        : null;
    if (!challenge || !this.matches(challenge, code)) throw invalidCode();
    return challenge;
  }

  async consume(challenge: AuthChallenge, tx: Prisma.TransactionClient): Promise<void> {
    const { count } = await tx.authChallenge.updateMany({
      where: { id: challenge.id, codeHash: challenge.codeHash, consumedAt: null },
      data: { consumedAt: new Date(), passwordHash: null },
    });
    if (count === 0) throw invalidCode();
  }

  private async issueCode(challenge: AuthChallenge): Promise<Challenge> {
    const code = String(randomInt(10 ** CODE_LENGTH)).padStart(CODE_LENGTH, '0');
    const expiresAt = new Date(Date.now() + CODE_MINUTES * 60_000);
    await this.prisma.authChallenge.update({
      where: { id: challenge.id },
      data: { codeHash: this.hash(challenge.id, code), attempts: 0, expiresAt },
    });
    await this.deliver(challenge, code);
    return { challengeId: challenge.id, expiresAt: expiresAt.toISOString() };
  }

  private async deliver(challenge: AuthChallenge, code: string): Promise<void> {
    const { purpose, channel, destination } = challenge;
    const accountExists =
      (await this.prisma.user.count({
        where: channel === 'EMAIL' ? { email: destination } : { phone: destination },
      })) > 0;
    const send = (subject: string, text: string) =>
      this.senderFor(channel).send({ to: destination, subject, text });

    if (purpose === 'SIGNUP') {
      try {
        // An existing owner is told privately. The caller gets the same answer either way.
        await (accountExists
          ? send(
              'You already have a Voyago account',
              'Someone tried to sign up to Voyago with this contact, but you already have an account. Log in instead. If this wasn’t you, ignore this message.',
            )
          : send(
              'Your Voyago code',
              `${code} is your Voyago sign-up code. It works for ${CODE_MINUTES} minutes. Never share it.`,
            ));
      } catch (error) {
        this.logger.error({ err: error, channel }, 'Could not send a sign-up code');
        throw new ApiError(
          HttpStatus.SERVICE_UNAVAILABLE,
          'DELIVERY_FAILED',
          'We couldn’t send your code. Try again in a minute.',
        );
      }
      return;
    }

    if (!accountExists) return;
    const action = purpose === 'LOGIN' ? 'login' : 'password reset';
    // Not awaited: the time a real send takes would reveal that the account exists.
    void send(
      `Your Voyago ${action} code`,
      `${code} is your Voyago ${action} code. It works for ${CODE_MINUTES} minutes. Never share it.`,
    ).catch((error: unknown) =>
      this.logger.error({ err: error, channel }, `Could not send a ${action} code`),
    );
  }

  private senderFor(channel: AuthChallenge['channel']): MessageSender {
    return channel === 'EMAIL' ? this.email : this.sms;
  }

  /** Keyed, because a plain hash of six digits could be reversed by trying them all. */
  private hash(challengeId: string, code: string): string {
    return createHmac('sha256', this.env.CODE_PEPPER)
      .update(`${challengeId}:${code}`)
      .digest('hex');
  }

  private matches(challenge: AuthChallenge, code: string): boolean {
    return timingSafeEqual(
      Buffer.from(challenge.codeHash),
      Buffer.from(this.hash(challenge.id, code)),
    );
  }
}
