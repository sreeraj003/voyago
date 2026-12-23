import { Body, Controller, Get, HttpCode, Ip, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import * as s from '@voyago/shared';
import { ApiContract, ZodPipe } from '../common/zod.js';
import type { User } from '../generated/prisma/client.js';
import { type Limit, RateLimiter } from '../redis/rate-limiter.js';
import { CurrentUser, Public } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { ChallengeService } from './challenge.service.js';
import { SessionService, toOwnAccount } from './session.service.js';

const SEND_PER_IP: Limit = { name: 'send-ip', max: 20, windowSeconds: 3600 };
const CHECK_PER_IP: Limit = { name: 'check-ip', max: 60, windowSeconds: 900 };
const REFRESH_PER_IP: Limit = { name: 'refresh-ip', max: 300, windowSeconds: 900 };

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly challenges: ChallengeService,
    private readonly sessions: SessionService,
    private readonly limiter: RateLimiter,
  ) {}

  @Public()
  @Get('methods')
  @ApiOperation({ summary: 'Which sign-in methods have a working provider' })
  @ApiContract({ status: 200, response: s.authMethodsSchema })
  methods(): s.AuthMethods {
    return this.challenges.methods;
  }

  @Public()
  @Post('signup/email')
  @HttpCode(202)
  @ApiOperation({ summary: 'Start a sign-up and email a code. The account exists after /verify' })
  @ApiContract({ body: s.signupEmailSchema, status: 202, response: s.challengeSchema })
  async signupWithEmail(
    @Body(new ZodPipe(s.signupEmailSchema)) body: s.SignupEmailInput,
    @Ip() ip: string,
  ): Promise<s.Challenge> {
    await this.limiter.consume(SEND_PER_IP, ip);
    return this.auth.signupWithEmail(body);
  }

  @Public()
  @Post('signup/phone')
  @HttpCode(202)
  @ApiOperation({ summary: 'Start a sign-up and text a code. The account exists after /verify' })
  @ApiContract({ body: s.signupPhoneSchema, status: 202, response: s.challengeSchema })
  async signupWithPhone(
    @Body(new ZodPipe(s.signupPhoneSchema)) body: s.SignupPhoneInput,
    @Ip() ip: string,
  ): Promise<s.Challenge> {
    await this.limiter.consume(SEND_PER_IP, ip);
    return this.auth.signupWithPhone(body);
  }

  @Public()
  @Post('login/email')
  @HttpCode(200)
  @ApiOperation({ summary: 'Log in with an email and password' })
  @ApiContract({ body: s.loginEmailSchema, status: 200, response: s.sessionSchema })
  async loginWithEmail(
    @Body(new ZodPipe(s.loginEmailSchema)) body: s.LoginEmailInput,
    @Ip() ip: string,
  ): Promise<s.Session> {
    await this.limiter.consume(CHECK_PER_IP, ip);
    return this.auth.loginWithEmail(body, ip);
  }

  @Public()
  @Post('login/phone')
  @HttpCode(202)
  @ApiOperation({ summary: 'Text a login code. Answers the same for unknown numbers' })
  @ApiContract({ body: s.loginPhoneSchema, status: 202, response: s.challengeSchema })
  async loginWithPhone(
    @Body(new ZodPipe(s.loginPhoneSchema)) body: s.LoginPhoneInput,
    @Ip() ip: string,
  ): Promise<s.Challenge> {
    await this.limiter.consume(SEND_PER_IP, ip);
    return this.auth.loginWithPhone(body);
  }

  @Public()
  @Post('verify')
  @HttpCode(200)
  @ApiOperation({ summary: 'Finish a sign-up or phone login with the code' })
  @ApiContract({ body: s.verifyCodeSchema, status: 200, response: s.sessionSchema })
  async verify(
    @Body(new ZodPipe(s.verifyCodeSchema)) body: s.VerifyCodeInput,
    @Ip() ip: string,
  ): Promise<s.Session> {
    await this.limiter.consume(CHECK_PER_IP, ip);
    return this.auth.verifyCode(body);
  }

  @Public()
  @Post('code/resend')
  @HttpCode(202)
  @ApiOperation({ summary: 'Replace a code with a new one' })
  @ApiContract({ body: s.resendCodeSchema, status: 202, response: s.challengeSchema })
  async resend(
    @Body(new ZodPipe(s.resendCodeSchema)) body: s.ResendCodeInput,
    @Ip() ip: string,
  ): Promise<s.Challenge> {
    await this.limiter.consume(SEND_PER_IP, ip);
    return this.challenges.resend(body.challengeId);
  }

  @Public()
  @Post('password/forgot')
  @HttpCode(202)
  @ApiOperation({ summary: 'Email a password reset code. Answers the same for unknown emails' })
  @ApiContract({ body: s.forgotPasswordSchema, status: 202, response: s.challengeSchema })
  async forgotPassword(
    @Body(new ZodPipe(s.forgotPasswordSchema)) body: s.ForgotPasswordInput,
    @Ip() ip: string,
  ): Promise<s.Challenge> {
    await this.limiter.consume(SEND_PER_IP, ip);
    return this.auth.forgotPassword(body);
  }

  @Public()
  @Post('password/reset')
  @HttpCode(204)
  @ApiOperation({ summary: 'Set a new password and end every session' })
  @ApiContract({ body: s.resetPasswordSchema, status: 204 })
  async resetPassword(
    @Body(new ZodPipe(s.resetPasswordSchema)) body: s.ResetPasswordInput,
    @Ip() ip: string,
  ): Promise<void> {
    await this.limiter.consume(CHECK_PER_IP, ip);
    await this.auth.resetPassword(body);
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  @ApiOperation({ summary: 'Swap a refresh token for a new pair. Reusing one ends the session' })
  @ApiContract({ body: s.refreshTokenSchema, status: 200, response: s.sessionSchema })
  async refresh(
    @Body(new ZodPipe(s.refreshTokenSchema)) body: s.RefreshTokenInput,
    @Ip() ip: string,
  ): Promise<s.Session> {
    await this.limiter.consume(REFRESH_PER_IP, ip);
    return this.sessions.refresh(body.refreshToken);
  }

  /** Public so that a person can still log out after their access token has expired. */
  @Public()
  @Post('logout')
  @HttpCode(204)
  @ApiOperation({ summary: 'End the session that owns this refresh token' })
  @ApiContract({ body: s.refreshTokenSchema, status: 204 })
  async logout(@Body(new ZodPipe(s.refreshTokenSchema)) body: s.RefreshTokenInput): Promise<void> {
    await this.sessions.logout(body.refreshToken);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'The signed-in person’s own account' })
  @ApiContract({ status: 200, response: s.ownAccountSchema })
  me(@CurrentUser() user: User): s.OwnAccount {
    return toOwnAccount(user);
  }
}
