import type {
  AuthMethods,
  Challenge,
  ErrorCode,
  ErrorDetail,
  ErrorResponse,
  ForgotPasswordInput,
  LoginEmailInput,
  LoginPhoneInput,
  OwnAccount,
  ResendCodeInput,
  ResetPasswordInput,
  Session,
  SignupEmailInput,
  SignupPhoneInput,
  VerifyCodeInput,
} from '@voyago/shared';

export class RequestError extends Error {
  constructor(
    readonly code: ErrorCode | 'OFFLINE',
    message: string,
    readonly details: ErrorDetail[] = [],
  ) {
    super(message);
  }
}

export interface SessionStore {
  get(): Session | null;
  save(session: Session): Promise<void>;
  clear(): Promise<void>;
}

const TIMEOUT_MS = 15_000;

export function createApiClient(baseUrl: string, store: SessionStore) {
  let refreshing: Promise<Session> | null = null;

  async function send<T>(
    method: 'GET' | 'POST',
    path: string,
    { body, token }: { body?: object; token?: string } = {},
  ): Promise<T> {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
    let response: Response;
    let text: string;
    try {
      response = await fetch(`${baseUrl}/api/v1${path}`, {
        method,
        headers: {
          ...(body && { 'Content-Type': 'application/json' }),
          ...(token && { Authorization: `Bearer ${token}` }),
        },
        body: body && JSON.stringify(body),
        signal: abort.signal,
      });
      text = await response.text();
    } catch {
      throw new RequestError('OFFLINE', 'Can’t reach Voyago. Check your connection and try again.');
    } finally {
      clearTimeout(timer);
    }

    const data = parse(text);
    if (response.ok) return data as T;
    const error = (data as ErrorResponse | undefined)?.error;
    if (error) throw new RequestError(error.code, error.message, error.details);
    throw new RequestError('INTERNAL_ERROR', 'Something went wrong on our side. Try again.');
  }

  /** Shared by every caller, because a refresh token works once and a second use ends the session. */
  function refresh(session: Session): Promise<Session> {
    refreshing ??= (async () => {
      try {
        const next = await send<Session>('POST', '/auth/refresh', {
          body: { refreshToken: session.refreshToken },
        });
        await store.save(next);
        return next;
      } catch (error) {
        // Being offline is no reason to sign someone out.
        if (error instanceof RequestError && endsSession(error)) await store.clear();
        throw error;
      } finally {
        refreshing = null;
      }
    })();
    return refreshing;
  }

  async function sendSignedIn<T>(method: 'GET' | 'POST', path: string, body?: object): Promise<T> {
    const session = store.get();
    if (!session) throw new RequestError('UNAUTHENTICATED', 'Log in to continue.');
    try {
      return await send<T>(method, path, { body, token: session.accessToken });
    } catch (error) {
      if (!(error instanceof RequestError)) throw error;
      if (error.code === 'ACCOUNT_SUSPENDED') await store.clear();
      if (error.code !== 'UNAUTHENTICATED') throw error;
      // Another request may have refreshed while this one was in flight.
      const current = store.get();
      if (!current) throw error;
      const next = current.accessToken === session.accessToken ? await refresh(current) : current;
      return send<T>(method, path, { body, token: next.accessToken });
    }
  }

  return {
    methods: () => send<AuthMethods>('GET', '/auth/methods'),
    signupWithEmail: (body: SignupEmailInput) =>
      send<Challenge>('POST', '/auth/signup/email', { body }),
    signupWithPhone: (body: SignupPhoneInput) =>
      send<Challenge>('POST', '/auth/signup/phone', { body }),
    loginWithEmail: (body: LoginEmailInput) => send<Session>('POST', '/auth/login/email', { body }),
    loginWithPhone: (body: LoginPhoneInput) =>
      send<Challenge>('POST', '/auth/login/phone', { body }),
    verifyCode: (body: VerifyCodeInput) => send<Session>('POST', '/auth/verify', { body }),
    resendCode: (body: ResendCodeInput) => send<Challenge>('POST', '/auth/code/resend', { body }),
    forgotPassword: (body: ForgotPasswordInput) =>
      send<Challenge>('POST', '/auth/password/forgot', { body }),
    resetPassword: (body: ResetPasswordInput) =>
      send<void>('POST', '/auth/password/reset', { body }),
    me: () => sendSignedIn<OwnAccount>('GET', '/auth/me'),
    logout: async (): Promise<void> => {
      const session = store.get();
      try {
        if (session) {
          await send<void>('POST', '/auth/logout', {
            body: { refreshToken: session.refreshToken },
          });
        }
      } catch {
        // Logging out must work offline. The server's copy then ends when it expires.
      } finally {
        await store.clear();
      }
    },
  };
}

function endsSession({ code }: RequestError): boolean {
  return code === 'SESSION_EXPIRED' || code === 'ACCOUNT_SUSPENDED' || code === 'VALIDATION_FAILED';
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
