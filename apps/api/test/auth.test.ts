import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { asha, type Harness, PASSWORD, startApp, wrong } from './harness.js';

let h: Harness;
beforeAll(async () => {
  h = await startApp();
});
beforeEach(() => h.reset());
afterAll(() => h.app.close());

const phoneUser = { fullName: 'Ravi K', username: 'ravi_k', phone: '98450 12345' };

describe('sign up with email', () => {
  it('creates the account only after the code is entered', async () => {
    const started = await h.post('/auth/signup/email', { ...asha, email: ' Asha@Example.com ' });
    expect(started.status).toBe(202);
    expect(await h.prisma.user.count()).toBe(0);
    expect(h.email.messages[0]?.to).toBe('asha@example.com');

    const { challengeId } = started.body;
    const verified = await h.post('/auth/verify', { challengeId, code: h.email.lastCode() });
    expect(verified.status).toBe(200);
    expect(verified.body.user).toMatchObject({
      username: 'asha_rides',
      email: 'asha@example.com',
      emailVerified: true,
      phoneVerified: false,
    });
    await h.get('/auth/me', verified.body.accessToken).expect(200);
  });

  it('stores the password with Argon2id and never returns it', async () => {
    const session = await h.signUp();
    const user = await h.prisma.user.findFirstOrThrow();
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
    expect(JSON.stringify(session)).not.toMatch(/password|argon2/i);
    const challenge = await h.prisma.authChallenge.findFirstOrThrow();
    expect(challenge.passwordHash).toBeNull();
  });

  it('answers the same for a registered email, and tells only its owner', async () => {
    await h.signUp();
    const fresh = await h.post('/auth/signup/email', {
      ...asha,
      username: 'someone',
      email: 'new@example.com',
    });
    const taken = await h.post('/auth/signup/email', { ...asha, username: 'someone_else' });
    expect(taken.status).toBe(fresh.status);
    expect(Object.keys(taken.body)).toEqual(Object.keys(fresh.body));
    expect(h.email.messages.at(-1)).toMatchObject({ to: asha.email });
    expect(h.email.messages.at(-1)?.text).toContain('already have an account');
    expect(h.email.messages.at(-1)?.text).not.toMatch(/\d{6}/);
  });

  it('rejects bad details, naming each field', async () => {
    const response = await h.post('/auth/signup/email', {
      fullName: 'A',
      username: 'no spaces!',
      email: 'nope',
      password: 'short',
    });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_FAILED');
    const fields = response.body.error.details.map((d: { field: string }) => d.field);
    expect(new Set(fields)).toEqual(new Set(['fullName', 'username', 'email', 'password']));
  });

  it('rejects a taken username, whatever its case', async () => {
    await h.signUp();
    const response = await h.post('/auth/signup/email', {
      ...asha,
      email: 'other@example.com',
      username: 'Asha_Rides',
    });
    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('USERNAME_TAKEN');
  });

  it('gives a contested username to one person and lets the other retry', async () => {
    const first = await h.post('/auth/signup/email', asha);
    const firstCode = h.email.lastCode();
    const second = await h.post('/auth/signup/email', { ...asha, email: 'b@example.com' });
    const secondCode = h.email.lastCode();
    const results = await Promise.all([
      h.post('/auth/verify', { challengeId: first.body.challengeId, code: firstCode }),
      h.post('/auth/verify', { challengeId: second.body.challengeId, code: secondCode }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const loser = results.find((r) => r.status === 409);
    expect(loser?.body.error.code).toBe('USERNAME_TAKEN');
    expect(await h.prisma.user.count()).toBe(1);
  });

  it('reports a failed delivery instead of pretending the code was sent', async () => {
    h.email.failing = true;
    const response = await h.post('/auth/signup/email', asha);
    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('DELIVERY_FAILED');
  });
});

describe('codes', () => {
  it('stop working after five wrong guesses, even when sent in parallel', async () => {
    const { body } = await h.post('/auth/signup/email', asha);
    const code = h.email.lastCode();
    const guess = { challengeId: body.challengeId, code: wrong(code) };
    await Promise.all(Array.from({ length: 8 }, () => h.post('/auth/verify', guess).expect(400)));
    const { attempts } = await h.prisma.authChallenge.findFirstOrThrow();
    expect(attempts).toBe(5);
    await h.post('/auth/verify', { challengeId: body.challengeId, code }).expect(400);
  });

  it('expire', async () => {
    const { body } = await h.post('/auth/signup/email', asha);
    await h.prisma.authChallenge.updateMany({ data: { expiresAt: new Date(Date.now() - 1) } });
    const code = h.email.lastCode();
    await h.post('/auth/verify', { challengeId: body.challengeId, code }).expect(400);
  });

  it('work once', async () => {
    const { body } = await h.post('/auth/signup/email', asha);
    const attempt = { challengeId: body.challengeId, code: h.email.lastCode() };
    const results = await Promise.all([
      h.post('/auth/verify', attempt),
      h.post('/auth/verify', attempt),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 400]);
  });

  it('are replaced by a resend', async () => {
    const { body } = await h.post('/auth/signup/email', asha);
    const { challengeId } = body;
    const old = h.email.lastCode();
    await h.post('/auth/code/resend', { challengeId }).expect(202);
    const fresh = h.email.lastCode();
    if (old !== fresh) await h.post('/auth/verify', { challengeId, code: old }).expect(400);
    await h.post('/auth/verify', { challengeId, code: fresh }).expect(200);
  });

  it('are stored only as a keyed hash', async () => {
    await h.post('/auth/signup/email', asha);
    const row = await h.prisma.authChallenge.findFirstOrThrow();
    expect(JSON.stringify(row)).not.toContain(h.email.lastCode());
  });

  it('for a password reset cannot be used to log in', async () => {
    await h.signUp();
    const { body } = await h.post('/auth/password/forgot', { email: asha.email });
    const code = h.email.lastCode();
    await h.post('/auth/verify', { challengeId: body.challengeId, code }).expect(400);
  });

  it('are limited per destination', async () => {
    for (let i = 0; i < 5; i++) {
      await h.post('/auth/login/phone', { phone: phoneUser.phone }).expect(202);
    }
    const response = await h.post('/auth/login/phone', { phone: phoneUser.phone });
    expect(response.status).toBe(429);
    expect(Number(response.headers['retry-after'])).toBeGreaterThan(0);
  });
});

describe('phone', () => {
  it('signs up and then logs in with codes', async () => {
    const signup = await h.post('/auth/signup/phone', phoneUser).expect(202);
    expect(h.sms.messages[0]?.to).toBe('+919845012345');
    await h
      .post('/auth/verify', { challengeId: signup.body.challengeId, code: h.sms.lastCode() })
      .expect(200);

    const login = await h.post('/auth/login/phone', { phone: '+91 98450 12345' }).expect(202);
    const session = await h
      .post('/auth/verify', { challengeId: login.body.challengeId, code: h.sms.lastCode() })
      .expect(200);
    expect(session.body.user).toMatchObject({ phoneVerified: true, email: null });
  });

  it('answers the same for an unknown number and sends nothing', async () => {
    const response = await h.post('/auth/login/phone', { phone: '9845099999' });
    expect(response.status).toBe(202);
    expect(Object.keys(response.body)).toEqual(['challengeId', 'expiresAt']);
    expect(h.sms.messages).toHaveLength(0);
  });

  it('is refused when no SMS provider is configured', async () => {
    h.sms.available = false;
    const methods = await h.get('/auth/methods');
    expect(methods.body).toEqual({ email: true, phone: false });
    const response = await h.post('/auth/signup/phone', phoneUser);
    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('METHOD_UNAVAILABLE');
  });
});

describe('log in with email', () => {
  it('accepts the right password', async () => {
    await h.signUp();
    const response = await h.post('/auth/login/email', {
      email: 'ASHA@example.com',
      password: PASSWORD,
    });
    expect(response.status).toBe(200);
    expect(response.body.user.username).toBe('asha_rides');
  });

  it('gives one answer for a wrong password and an unknown email', async () => {
    await h.signUp();
    const answers = await Promise.all([
      h.post('/auth/login/email', { email: asha.email, password: 'wrong-password' }),
      h.post('/auth/login/email', { email: 'nobody@example.com', password: 'wrong-password' }),
    ]);
    for (const { status, body } of answers) {
      expect(status).toBe(401);
      expect(body.error.code).toBe('INVALID_CREDENTIALS');
    }
    expect(answers[0].body.error.message).toBe(answers[1].body.error.message);
  });

  it('blocks repeated guesses, including a right one', async () => {
    await h.signUp();
    for (let i = 0; i < 5; i++) {
      await h.post('/auth/login/email', { email: asha.email, password: 'wrong' }).expect(401);
    }
    const response = await h.post('/auth/login/email', { email: asha.email, password: PASSWORD });
    expect(response.status).toBe(429);
    expect(response.body.error.code).toBe('RATE_LIMITED');
  });

  it('refuses a suspended account and cuts off its open session', async () => {
    const session = await h.signUp();
    await h.prisma.user.updateMany({ data: { status: 'SUSPENDED' } });
    await h.post('/auth/login/email', { email: asha.email, password: PASSWORD }).expect(403);
    await h.get('/auth/me', session.accessToken).expect(403);
    await h.post('/auth/refresh', { refreshToken: session.refreshToken }).expect(403);
  });
});

describe('sessions', () => {
  it('need a valid token', async () => {
    await h.get('/auth/me').expect(401);
    await h.get('/auth/me', 'not-a-token').expect(401);
  });

  it('refresh with a new token each time', async () => {
    const first = await h.signUp();
    const second = await h.post('/auth/refresh', { refreshToken: first.refreshToken }).expect(200);
    expect(second.body.refreshToken).not.toBe(first.refreshToken);
    await h.get('/auth/me', second.body.accessToken).expect(200);
    await h.post('/auth/refresh', { refreshToken: second.body.refreshToken }).expect(200);
  });

  it('end when an old refresh token is replayed', async () => {
    const first = await h.signUp();
    const second = await h.post('/auth/refresh', { refreshToken: first.refreshToken }).expect(200);
    const replay = await h.post('/auth/refresh', { refreshToken: first.refreshToken });
    expect(replay.status).toBe(401);
    expect(replay.body.error.code).toBe('SESSION_EXPIRED');
    await h.get('/auth/me', second.body.accessToken).expect(401);
    await h.post('/auth/refresh', { refreshToken: second.body.refreshToken }).expect(401);
  });

  it('end at logout, on that device only', async () => {
    const phone = await h.signUp();
    const laptop = await h.post('/auth/login/email', { email: asha.email, password: PASSWORD });
    await h.post('/auth/logout', { refreshToken: phone.refreshToken }).expect(204);
    await h.get('/auth/me', phone.accessToken).expect(401);
    await h.post('/auth/refresh', { refreshToken: phone.refreshToken }).expect(401);
    await h.get('/auth/me', laptop.body.accessToken).expect(200);
  });

  it('show each person only their own account', async () => {
    const mine = await h.signUp();
    const theirs = await h.signUp({ ...asha, email: 'b@example.com', username: 'binu' });
    expect((await h.get('/auth/me', mine.accessToken)).body.email).toBe(asha.email);
    expect((await h.get('/auth/me', theirs.accessToken)).body.email).toBe('b@example.com');
  });

  it('keep refresh tokens only as hashes', async () => {
    const { refreshToken } = await h.signUp();
    const rows = await h.prisma.refreshToken.findMany();
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain(refreshToken);
  });
});

describe('password reset', () => {
  it('sets the new password and signs out every device', async () => {
    const session = await h.signUp();
    const { body } = await h.post('/auth/password/forgot', { email: asha.email }).expect(202);
    const newPassword = 'coorg-in-the-monsoon';
    await h
      .post('/auth/password/reset', {
        challengeId: body.challengeId,
        code: h.email.lastCode(),
        newPassword,
      })
      .expect(204);
    await h.get('/auth/me', session.accessToken).expect(401);
    await h.post('/auth/login/email', { email: asha.email, password: PASSWORD }).expect(401);
    await h.post('/auth/login/email', { email: asha.email, password: newPassword }).expect(200);
  });

  it('answers the same for an unknown email and sends nothing', async () => {
    await h.post('/auth/password/forgot', { email: 'nobody@example.com' }).expect(202);
    expect(h.email.messages).toHaveLength(0);
  });
});

describe('database rules', () => {
  it('refuse an account with no contact, and a duplicate contact', async () => {
    const base = { fullName: 'X Y', username: 'nobody' };
    await expect(h.prisma.user.create({ data: base })).rejects.toThrow();
    await h.prisma.user.create({ data: { ...base, email: 'x@example.com' } });
    await expect(
      h.prisma.user.create({ data: { ...base, username: 'other', email: 'x@example.com' } }),
    ).rejects.toThrow();
  });
});
