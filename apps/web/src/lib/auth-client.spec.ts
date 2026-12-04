import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthApiError, login, getCurrentUser, logout } from './auth-client.js';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('authentication API client', () => {
  it('uses the same-origin BFF for CSRF and login with the token header', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ csrfToken: 'csrf-value' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            user: {
              id: 'user-id',
              fullName: 'Client',
              email: 'client@example.test',
              emailVerifiedAt: null,
              role: 'CLIENT',
            },
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    const result = await login({
      email: 'client@example.test',
      password: 'synthetic-password',
    });

    expect(result.user.emailVerifiedAt).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/auth/csrf');
    expect(fetchMock.mock.calls[1]?.[0]).toBe('/api/auth/login');
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      method: 'GET',
      credentials: 'include',
      cache: 'no-store',
    });
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-CSRF-Token': 'csrf-value',
      },
    });
  });

  it('returns null when there is no authenticated session', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(null, { status: 401 })),
    );
    await expect(getCurrentUser()).resolves.toBeNull();
  });

  it('surfaces safe API error messages and status codes', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ csrfToken: 'csrf-value' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ message: 'Invalid email or password.' }),
          {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          },
        ),
      );
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      login({ email: 'client@example.test', password: 'wrong-password' }),
    ).rejects.toMatchObject({
      name: 'AuthApiError',
      message: 'Invalid email or password.',
      status: 401,
    });
    expect(new AuthApiError('failure', 503).status).toBe(503);
  });

  it('uses the CSRF handshake for logout', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ csrfToken: 'csrf-value' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    await expect(logout()).resolves.toBeUndefined();
    expect(fetchMock.mock.calls[1]?.[1]).toMatchObject({
      method: 'POST',
      headers: { 'X-CSRF-Token': 'csrf-value' },
      credentials: 'include',
    });
  });
});
