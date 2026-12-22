import { createHash, randomBytes } from 'node:crypto';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { OwnAccount, Session as SessionResponse } from '@voyago/shared';
import { ApiError } from '../common/api-error.js';
import { ENV, type Env } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma, User } from '../generated/prisma/client.js';

const ACCESS_TOKEN_SECONDS = 15 * 60;
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const JWT_OPTIONS = { issuer: 'voyago', audience: 'voyago-api' };

interface AccessTokenClaims {
  sub: string;
  sid: string;
}

export interface AuthContext {
  sessionId: string;
  user: User;
}

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const sessionExpiry = () => new Date(Date.now() + SESSION_MS);

const sessionExpired = () =>
  new ApiError(HttpStatus.UNAUTHORIZED, 'SESSION_EXPIRED', 'Your session has ended. Log in again.');

export const accountSuspended = () =>
  new ApiError(
    HttpStatus.FORBIDDEN,
    'ACCOUNT_SUSPENDED',
    'This account is suspended. Contact support for help.',
  );

@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  /** Signs a person in on a new device. */
  async start(user: User, db: Prisma.TransactionClient = this.prisma): Promise<SessionResponse> {
    if (user.status !== 'ACTIVE') throw accountSuspended();
    await db.session.deleteMany({ where: { userId: user.id, expiresAt: { lt: new Date() } } });
    const { id } = await db.session.create({
      data: { userId: user.id, expiresAt: sessionExpiry() },
    });
    return this.issueTokens(db, id, user);
  }

  /** Swaps a refresh token for a new pair. Each token works once. */
  async refresh(refreshToken: string): Promise<SessionResponse> {
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(refreshToken) },
      include: { session: { include: { user: true } } },
    });
    if (!stored) throw sessionExpired();
    const { session } = stored;
    if (session.revokedAt || session.expiresAt <= new Date()) throw sessionExpired();
    if (session.user.status !== 'ACTIVE') throw accountSuspended();

    const renewed = await this.prisma.$transaction(async (tx) => {
      // The condition makes the database pick one winner when a token is presented twice at once.
      const { count } = await tx.refreshToken.updateMany({
        where: { id: stored.id, usedAt: null },
        data: { usedAt: new Date() },
      });
      if (count === 0) return null;
      const extended = await tx.session.updateMany({
        where: { id: session.id, revokedAt: null },
        data: { expiresAt: sessionExpiry() },
      });
      if (extended.count === 0) return null;
      return this.issueTokens(tx, session.id, session.user);
    });

    if (!renewed) {
      // A replayed token means someone else may hold a copy, so the whole session ends.
      await this.revoke(session.id);
      throw sessionExpired();
    }
    return renewed;
  }

  async logout(refreshToken: string): Promise<void> {
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(refreshToken) },
    });
    if (stored) await this.revoke(stored.sessionId);
  }

  async revokeAll(userId: string, db: Prisma.TransactionClient = this.prisma): Promise<void> {
    await db.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** Checks the database as well as the signature, so logout and suspension apply immediately. */
  async authenticate(accessToken: string): Promise<AuthContext | null> {
    let claims: AccessTokenClaims;
    try {
      claims = await this.jwt.verifyAsync<AccessTokenClaims>(accessToken, {
        ...JWT_OPTIONS,
        secret: this.env.JWT_ACCESS_SECRET,
        algorithms: ['HS256'],
      });
    } catch {
      return null;
    }
    const session = await this.prisma.session.findUnique({
      where: { id: claims.sid, userId: claims.sub, revokedAt: null, expiresAt: { gt: new Date() } },
      include: { user: true },
    });
    if (!session) return null;
    if (session.user.status !== 'ACTIVE') throw accountSuspended();
    return { sessionId: session.id, user: session.user };
  }

  private async revoke(sessionId: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async issueTokens(
    db: Prisma.TransactionClient,
    sessionId: string,
    user: User,
  ): Promise<SessionResponse> {
    const refreshToken = randomBytes(32).toString('base64url');
    await db.refreshToken.create({ data: { sessionId, tokenHash: hashToken(refreshToken) } });
    const claims: AccessTokenClaims = { sub: user.id, sid: sessionId };
    return {
      accessToken: await this.jwt.signAsync(claims, {
        ...JWT_OPTIONS,
        secret: this.env.JWT_ACCESS_SECRET,
        algorithm: 'HS256',
        expiresIn: ACCESS_TOKEN_SECONDS,
      }),
      accessTokenExpiresAt: new Date(Date.now() + ACCESS_TOKEN_SECONDS * 1000).toISOString(),
      refreshToken,
      user: toOwnAccount(user),
    };
  }
}

export function toOwnAccount(user: User): OwnAccount {
  return {
    id: user.id,
    fullName: user.fullName,
    username: user.username,
    email: user.email,
    phone: user.phone,
    emailVerified: user.emailVerifiedAt !== null,
    phoneVerified: user.phoneVerifiedAt !== null,
    createdAt: user.createdAt.toISOString(),
  };
}
