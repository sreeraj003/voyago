import {
  type CanActivate,
  createParamDecorator,
  type ExecutionContext,
  HttpStatus,
  Injectable,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ApiError } from '../common/api-error.js';
import { type AuthContext, SessionService } from './session.service.js';

type AuthedRequest = Request & { auth?: AuthContext };

const IS_PUBLIC = 'isPublic';

/** Every route needs a signed-in person unless it carries this. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const CurrentUser = createParamDecorator((_: unknown, context: ExecutionContext) => {
  const { auth } = context.switchToHttp().getRequest<AuthedRequest>();
  if (!auth) throw new Error('CurrentUser was used on a public route');
  return auth.user;
});

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride(IS_PUBLIC, [context.getHandler(), context.getClass()])) {
      return true;
    }
    const request = context.switchToHttp().getRequest<AuthedRequest>();
    const token = /^Bearer (\S+)$/.exec(request.headers.authorization ?? '')?.[1];
    const auth = token ? await this.sessions.authenticate(token) : null;
    if (!auth) {
      throw new ApiError(HttpStatus.UNAUTHORIZED, 'UNAUTHENTICATED', 'Log in to continue.');
    }
    request.auth = auth;
    return true;
  }
}
