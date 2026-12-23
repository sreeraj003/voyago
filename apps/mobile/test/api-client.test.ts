import type { Session } from '@voyago/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApiClient, type SessionStore } from '../src/lib/api-client';

const session = (n: number) =>
  ({ accessToken: `access-${n}`, refreshToken: `refresh-${n}` }) as Session;
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
const failure = (status: number, code: string) => json(status, { error: { code, message: code } });

let current: Session | null;
const store: SessionStore = {
  get: () => current,
  save: async (next) => void (current = next),
  clear: async () => void (current = null),
};
const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const calls = (path: string) => fetchMock.mock.calls.filter(([url]) => url.endsWith(path)).length;
const tokenOf = (init: RequestInit) => new Headers(init.headers).get('Authorization');

const api = createApiClient('http://api.test', store);
beforeEach(() => {
  current = session(1);
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('an expired access token', () => {
  it('is refreshed once, even when several requests fail together', async () => {
    fetchMock.mockImplementation(async (url, init) => {
      if (url.endsWith('/auth/refresh')) return json(200, session(2));
      return tokenOf(init) === 'Bearer access-2'
        ? json(200, { username: 'asha' })
        : failure(401, 'UNAUTHENTICATED');
    });
    const results = await Promise.all([api.me(), api.me(), api.me()]);
    expect(results).toHaveLength(3);
    expect(calls('/auth/refresh')).toBe(1);
    expect(current?.refreshToken).toBe('refresh-2');
  });

  it('signs the person out when the session has ended', async () => {
    fetchMock.mockImplementation(async (url) =>
      url.endsWith('/auth/refresh')
        ? failure(401, 'SESSION_EXPIRED')
        : failure(401, 'UNAUTHENTICATED'),
    );
    await expect(api.me()).rejects.toMatchObject({ code: 'SESSION_EXPIRED' });
    expect(current).toBeNull();
  });

  it('keeps the person signed in when the refresh fails for lack of a network', async () => {
    fetchMock.mockImplementation(async (url) => {
      if (url.endsWith('/auth/refresh')) throw new TypeError('network');
      return failure(401, 'UNAUTHENTICATED');
    });
    await expect(api.me()).rejects.toMatchObject({ code: 'OFFLINE' });
    expect(current).toEqual(session(1));
  });
});

it('logs out on this device even when the API cannot be reached', async () => {
  fetchMock.mockRejectedValue(new TypeError('network'));
  await api.logout();
  expect(current).toBeNull();
});

it('explains a response that is not from the API', async () => {
  fetchMock.mockResolvedValue(new Response('<html>Bad gateway</html>', { status: 502 }));
  await expect(api.methods()).rejects.toMatchObject({ code: 'INTERNAL_ERROR' });
});
