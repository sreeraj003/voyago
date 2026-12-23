import { HttpStatus, Injectable } from '@nestjs/common';
import type {
  Challenge,
  ForgotPasswordInput,
  LoginEmailInput,
  LoginPhoneInput,
  ResetPasswordInput,
  Session,
  SignupEmailInput,
  SignupPhoneInput,
  VerifyCodeInput,
} from '@voyago/shared';
import { ApiError } from '../common/api-error.js';
import { PrismaService } from '../database/prisma.service.js';
import { type AuthChallenge, Prisma } from '../generated/prisma/client.js';
import { type Limit, RateLimiter } from '../redis/rate-limiter.js';
import { ChallengeService, invalidCode } from './challenge.service.js';
import { PasswordHasher } from './password-hasher.js';
import { SessionService } from './session.service.js';

// The first stops one source guessing at an account. The second caps guesses spread over many sources.
const LOGIN_PER_ACCOUNT_AND_IP: Limit = { name: 'login-account-ip', max: 5, windowSeconds: 900 };
const LOGIN_PER_ACCOUNT: Limit = { name: 'login-account', max: 50, windowSeconds: 3600 };

const usernameTaken = () =>
  new ApiError(HttpStatus.CONFLICT, 'USERNAME_TAKEN', 'That username is taken. Try another.', {
    details: [{ field: 'username', message: 'That username is taken. Try another.' }],
  });

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly challenges: ChallengeService,
    private readonly sessions: SessionService,
    private readonly passwords: PasswordHasher,
    private readonly limiter: RateLimiter,
  ) {}

  async signupWithEmail(input: SignupEmailInput): Promise<Challenge> {
    await this.requireFreeUsername(input.username);
    return this.challenges.create({
      purpose: 'SIGNUP',
      channel: 'EMAIL',
      destination: input.email,
      fullName: input.fullName,
      username: input.username,
      passwordHash: await this.passwords.hash(input.password),
    });
  }

  async signupWithPhone(input: SignupPhoneInput): Promise<Challenge> {
    await this.requireFreeUsername(input.username);
    return this.challenges.create({
      purpose: 'SIGNUP',
      channel: 'PHONE',
      destination: input.phone,
      fullName: input.fullName,
      username: input.username,
    });
  }

  async loginWithEmail({ email, password }: LoginEmailInput, ip: string): Promise<Session> {
    const accountAndIp = `${email}|${ip}`;
    await this.limiter.consume(LOGIN_PER_ACCOUNT_AND_IP, accountAndIp);
    await this.limiter.consume(LOGIN_PER_ACCOUNT, email);

    const user = await this.prisma.user.findUnique({ where: { email } });
    const matches = await this.passwords.verify(user?.passwordHash, password);
    if (!user || !matches) {
      throw new ApiError(
        HttpStatus.UNAUTHORIZED,
        'INVALID_CREDENTIALS',
        'That email and password don’t match. Check them and try again.',
      );
    }
    await this.limiter.reset(LOGIN_PER_ACCOUNT_AND_IP, accountAndIp);
    await this.limiter.reset(LOGIN_PER_ACCOUNT, email);
    return this.sessions.start(user);
  }

  loginWithPhone({ phone }: LoginPhoneInput): Promise<Challenge> {
    return this.challenges.create({ purpose: 'LOGIN', channel: 'PHONE', destination: phone });
  }

  /** Finishes a sign-up or a phone login. */
  async verifyCode({ challengeId, code }: VerifyCodeInput): Promise<Session> {
    const challenge = await this.challenges.verify(challengeId, code, ['SIGNUP', 'LOGIN']);
    return challenge.purpose === 'SIGNUP'
      ? this.completeSignup(challenge)
      : this.completePhoneLogin(challenge);
  }

  forgotPassword({ email }: ForgotPasswordInput): Promise<Challenge> {
    return this.challenges.create({
      purpose: 'PASSWORD_RESET',
      channel: 'EMAIL',
      destination: email,
    });
  }

  async resetPassword({ challengeId, code, newPassword }: ResetPasswordInput): Promise<void> {
    const challenge = await this.challenges.verify(challengeId, code, ['PASSWORD_RESET']);
    const passwordHash = await this.passwords.hash(newPassword);
    await this.prisma.$transaction(async (tx) => {
      await this.challenges.consume(challenge, tx);
      const user = await tx.user.findUnique({ where: { email: challenge.destination } });
      if (!user) throw invalidCode();
      await tx.user.update({ where: { id: user.id }, data: { passwordHash } });
      // Whoever knew the old password is signed out everywhere.
      await this.sessions.revokeAll(user.id, tx);
    });
    await this.limiter.reset(LOGIN_PER_ACCOUNT, challenge.destination);
  }

  private async completeSignup(challenge: AuthChallenge): Promise<Session> {
    const { fullName, username, passwordHash, destination, channel } = challenge;
    if (!fullName || !username) throw new Error('A sign-up challenge is missing its details');
    const now = new Date();
    try {
      return await this.prisma.$transaction(async (tx) => {
        await this.challenges.consume(challenge, tx);
        const user = await tx.user.create({
          data: {
            fullName,
            username,
            passwordHash,
            ...(channel === 'EMAIL'
              ? { email: destination, emailVerifiedAt: now }
              : { phone: destination, phoneVerifiedAt: now }),
          },
        });
        return this.sessions.start(user, tx);
      });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
        throw error;
      }
      // Someone took the username, or finished another sign-up with this contact, in the meantime.
      await this.requireFreeUsername(username);
      throw new ApiError(
        HttpStatus.CONFLICT,
        'ACCOUNT_EXISTS',
        'You already have an account. Log in instead.',
      );
    }
  }

  private completePhoneLogin(challenge: AuthChallenge): Promise<Session> {
    return this.prisma.$transaction(async (tx) => {
      await this.challenges.consume(challenge, tx);
      const user = await tx.user.findUnique({ where: { phone: challenge.destination } });
      if (!user) throw invalidCode();
      return this.sessions.start(user, tx);
    });
  }

  /** Usernames are public, so saying that one is taken reveals nothing private. */
  private async requireFreeUsername(username: string): Promise<void> {
    if (await this.prisma.user.count({ where: { username } })) throw usernameTaken();
  }
}
