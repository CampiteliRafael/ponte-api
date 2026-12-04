import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { proxyToApi } from './api-proxy.js';

const internalSecret = 'internal-api-secret-for-tests-1234567890';

function createFetchMock(response: Response | (() => Response)) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    void input;
    void init;
    return typeof response === 'function' ? response() : response;
  });
}

beforeEach(() => {
  vi.stubEnv('API_INTERNAL_URL', 'http://api.internal:3001');
  vi.stubEnv('API_INTERNAL_SHARED_SECRET', internalSecret);
  vi.stubEnv('NODE_ENV', 'test');
  vi.stubEnv('BFF_TRUSTED_INGRESS', 'true');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('Next.js API BFF proxy', () => {
  it('forwards approved headers and cookies', async () => {
    const upstream = new Response(JSON.stringify({ success: true }), {
      status: 201,
      headers: { 'Content-Type': 'application/json' },
    });
    upstream.headers.append(
      'Set-Cookie',
      'ponte_session=opaque; HttpOnly; SameSite=Lax; Path=/',
    );
    upstream.headers.append(
      'Set-Cookie',
      'ponte_csrf=csrf; SameSite=Lax; Path=/',
    );
    const fetchMock = createFetchMock(upstream);
    vi.stubGlobal('fetch', fetchMock);

    const request = new Request(
      'https://web.example.test/api/auth/login?source=form',
      {
        method: 'POST',
        headers: {
          Origin: 'https://web.example.test',
          Cookie: 'ponte_session=opaque; ponte_csrf=csrf',
          'X-CSRF-Token': 'csrf',
          'X-Forwarded-For': '203.0.113.8',
          'Content-Type': 'application/json',
          Authorization: 'Bearer untrusted-browser-token',
          'X-Forwarded-User': 'forged-admin',
        },
        body: JSON.stringify({
          email: 'client@example.test',
          password: 'synthetic-password',
        }),
      },
    );

    const response = await proxyToApi(request, ['auth', 'login']);
    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({ success: true });

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe(
      'http://api.internal:3001/api/v1/auth/login?source=form',
    );
    const headers = new Headers(init?.headers);
    expect(headers.get('x-internal-api-key')).toBe(internalSecret);
    expect(headers.get('origin')).toBe('https://web.example.test');
    expect(headers.get('cookie')).toContain('ponte_session=opaque');
    expect(headers.get('x-csrf-token')).toBe('csrf');
    expect(headers.get('x-forwarded-for')).toBe('203.0.113.8');
    expect(headers.has('authorization')).toBe(false);
    expect(headers.has('x-forwarded-user')).toBe(false);
    expect(init?.cache).toBe('no-store');
    expect(init?.redirect).toBe('manual');
    expect(init?.signal).toBeInstanceOf(AbortSignal);

    const forwardedCookies = response.headers.getSetCookie();
    expect(forwardedCookies).toHaveLength(2);
    expect(forwardedCookies[0]).toContain('HttpOnly');
    expect(forwardedCookies[1]).toContain('ponte_csrf=csrf');
  });

  it('omits forwarded IP without trusted ingress', async () => {
    const fetchMock = createFetchMock(
      () => new Response(JSON.stringify({ success: true }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('BFF_TRUSTED_INGRESS', 'false');

    const request = new Request('https://web.example.test/api/auth/login', {
      method: 'POST',
      headers: {
        'X-Forwarded-For': '198.51.100.200',
        Origin: 'https://web.example.test',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: 'a@example.test', password: 'secret' }),
    });
    await proxyToApi(request, ['auth', 'login']);
    const [, init] = fetchMock.mock.calls[0]!;
    expect(new Headers(init?.headers).has('x-forwarded-for')).toBe(false);
  });

  it('allows only GET for the admin security alert endpoint', async () => {
    const fetchMock = createFetchMock(
      () =>
        new Response(JSON.stringify({ alerts: [], nextCursor: null }), {
          status: 200,
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const allowed = await proxyToApi(
      new Request(
        'https://web.example.test/api/admin/security/alerts?limit=20',
      ),
      ['admin', 'security', 'alerts'],
    );
    expect(allowed.status).toBe(200);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      '/api/v1/admin/security/alerts?limit=20',
    );

    const rejected = await proxyToApi(
      new Request('https://web.example.test/api/admin/security/alerts', {
        method: 'POST',
      }),
      ['admin', 'security', 'alerts'],
    );
    expect(rejected.status).toBe(405);
    expect(fetchMock).toHaveBeenCalledOnce();
  });
  it('allows POST for admin account actions', async () => {
    const fetchMock = createFetchMock(
      () =>
        new Response(JSON.stringify({ status: 'ADMIN_BLOCKED' }), {
          status: 200,
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const userId = '123e4567-e89b-42d3-a456-426614174000';
    const route = `/admin/accounts/${userId}/block`;

    const allowed = await proxyToApi(
      new Request(`https://web.example.test${route}`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Policy violation' }),
      }),
      ['admin', 'accounts', userId, 'block'],
    );
    expect(allowed.status).toBe(200);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(`/api/v1${route}`);

    const rejected = await proxyToApi(
      new Request(`https://web.example.test${route}`),
      ['admin', 'accounts', userId, 'block'],
    );
    expect(rejected.status).toBe(405);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('exposes initial password and block-review workflows with only required methods', async () => {
    const fetchMock = createFetchMock(
      () => new Response(JSON.stringify({ submitted: true }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const initialPassword = await proxyToApi(
      new Request('https://web.example.test/api/auth/password/initial', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: 'temporary',
          newPassword: 'personal',
        }),
      }),
      ['auth', 'password', 'initial'],
    );
    expect(initialPassword.status).toBe(200);

    const blockReview = await proxyToApi(
      new Request('https://web.example.test/api/account/block-review', {
        method: 'POST',
        body: JSON.stringify({
          email: 'blocked@example.test',
          password: 'synthetic-password',
          reason: 'Appeal',
        }),
      }),
      ['account', 'block-review'],
    );
    expect(blockReview.status).toBe(200);

    const reviewStatus = await proxyToApi(
      new Request('https://web.example.test/api/account/block-review/status', {
        method: 'POST',
        body: JSON.stringify({ token: 'opaque-review-token' }),
      }),
      ['account', 'block-review', 'status'],
    );
    expect(reviewStatus.status).toBe(200);

    const disallowed = await proxyToApi(
      new Request('https://web.example.test/api/account/block-review', {
        method: 'GET',
      }),
      ['account', 'block-review'],
    );
    expect(disallowed.status).toBe(405);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('allows profile updates only through the ADMIN account patch route', async () => {
    const fetchMock = createFetchMock(
      () =>
        new Response(JSON.stringify({ user: { id: 'target-id' } }), {
          status: 200,
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const userId = '123e4567-e89b-42d3-a456-426614174000';

    const allowed = await proxyToApi(
      new Request(`https://web.example.test/api/admin/accounts/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: 'Updated administrator',
          email: 'admin@example.test',
          reason: 'Corrected account details',
        }),
      }),
      ['admin', 'accounts', userId],
    );
    expect(allowed.status).toBe(200);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      `/api/v1/admin/accounts/${userId}`,
    );

    const wrongMethod = await proxyToApi(
      new Request(`https://web.example.test/api/admin/accounts/${userId}`, {
        method: 'POST',
      }),
      ['admin', 'accounts', userId],
    );
    expect(wrongMethod.status).toBe(405);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('exposes administrator search and block-review decisions through the BFF', async () => {
    const fetchMock = createFetchMock(
      () => new Response(JSON.stringify([]), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const reviewId = '123e4567-e89b-42d3-a456-426614174000';
    const routes: Array<{ path: string[]; method: string }> = [
      { path: ['admin', 'accounts', 'users'], method: 'GET' },
      { path: ['admin', 'accounts', 'audit'], method: 'GET' },
      { path: ['admin', 'accounts', 'block-reviews'], method: 'GET' },
      {
        path: ['admin', 'accounts', 'block-reviews', reviewId, 'decision'],
        method: 'POST',
      },
    ];

    for (const route of routes) {
      const response = await proxyToApi(
        new Request(`https://web.example.test/api/${route.path.join('/')}`, {
          method: route.method,
          ...(route.method === 'POST' ? { body: '{}' } : {}),
        }),
        route.path,
      );
      expect(response.status).toBe(200);
    }

    const rejected = await proxyToApi(
      new Request(
        `https://web.example.test/api/admin/accounts/block-reviews/${reviewId}/decision`,
      ),
      ['admin', 'accounts', 'block-reviews', reviewId, 'decision'],
    );
    expect(rejected.status).toBe(405);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });
  it('allows only the methods required by the request and proposal workflow', async () => {
    const fetchMock = createFetchMock(
      () => new Response(JSON.stringify({ success: true }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const requestId = '123e4567-e89b-42d3-a456-426614174000';
    const proposalId = '123e4567-e89b-42d3-a456-426614174001';

    const createProposal = await proxyToApi(
      new Request(
        `https://web.example.test/api/service-requests/${requestId}/proposals`,
        {
          method: 'POST',
          body: JSON.stringify({ amountCents: 10000 }),
        },
      ),
      ['service-requests', requestId, 'proposals'],
    );
    expect(createProposal.status).toBe(200);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      `/api/v1/service-requests/${requestId}/proposals`,
    );

    const attachment = await proxyToApi(
      new Request(
        `https://web.example.test/api/service-requests/${requestId}/attachments/${proposalId}`,
        { method: 'GET' },
      ),
      ['service-requests', requestId, 'attachments', proposalId],
    );
    expect(attachment.status).toBe(200);

    const acceptProposal = await proxyToApi(
      new Request(
        `https://web.example.test/api/proposals/${proposalId}/accept`,
        {
          method: 'POST',
          body: '{}',
        },
      ),
      ['proposals', proposalId, 'accept'],
    );
    expect(acceptProposal.status).toBe(200);

    const updateProposal = await proxyToApi(
      new Request(`https://web.example.test/api/proposals/${proposalId}`, {
        method: 'PATCH',
        body: JSON.stringify({ amountCents: 12000 }),
      }),
      ['proposals', proposalId],
    );
    expect(updateProposal.status).toBe(200);

    const wrongMethod = await proxyToApi(
      new Request(`https://web.example.test/api/proposals/${proposalId}`, {
        method: 'POST',
      }),
      ['proposals', proposalId],
    );
    expect(wrongMethod.status).toBe(405);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it('enforces the 1 MB request body limit before calling the API', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const request = new Request('https://web.example.test/api/auth/register', {
      method: 'POST',
      body: 'x'.repeat(1_048_577),
    });

    const response = await proxyToApi(request, ['auth', 'register']);
    expect(response.status).toBe(413);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('allows occurrence uploads over 1 MB but enforces the 16 MB limit', async () => {
    const fetchMock = createFetchMock(
      () =>
        new Response(JSON.stringify({ id: 'occurrence-id' }), {
          status: 201,
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const occurrenceId = '123e4567-e89b-42d3-a456-426614174000';
    const allowed = await proxyToApi(
      new Request('https://web.example.test/api/occurrences', {
        method: 'POST',
        body: 'x'.repeat(1_048_577),
      }),
      ['occurrences'],
    );
    expect(allowed.status).toBe(201);
    expect(fetchMock).toHaveBeenCalledOnce();

    const oversized = await proxyToApi(
      new Request(
        `https://web.example.test/api/occurrences/${occurrenceId}/messages`,
        {
          method: 'POST',
          body: 'x'.repeat(16 * 1024 * 1024 + 1),
        },
      ),
      ['occurrences', occurrenceId, 'messages'],
    );
    expect(oversized.status).toBe(413);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('rejects invalid path segments and unsupported methods', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const request = new Request('https://web.example.test/api/auth/me');

    await expect((await proxyToApi(request, ['auth', '..'])).status).toBe(400);
    await expect(
      (
        await proxyToApi(
          new Request('https://web.example.test/api/auth/me', {
            method: 'OPTIONS',
          }),
          ['auth', 'me'],
        )
      ).status,
    ).toBe(405);
    const hiddenRoute = await proxyToApi(
      new Request('https://web.example.test/api/internal/debug'),
      ['internal', 'debug'],
    );
    expect(hiddenRoute.status).toBe(404);
    const wrongMethod = await proxyToApi(
      new Request('https://web.example.test/api/auth/login'),
      ['auth', 'login'],
    );
    expect(wrongMethod.status).toBe(405);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('fails closed when the internal credential or API URL is invalid', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('API_INTERNAL_SHARED_SECRET', 'short');
    const missingSecret = await proxyToApi(
      new Request('https://web.example.test/api/auth/me'),
      ['auth', 'me'],
    );
    expect(missingSecret.status).toBe(503);

    vi.stubEnv('API_INTERNAL_SHARED_SECRET', internalSecret);
    vi.stubEnv('API_INTERNAL_URL', 'https://user:password@api.internal/path');
    const invalidUrl = await proxyToApi(
      new Request('https://web.example.test/api/auth/me'),
      ['auth', 'me'],
    );
    expect(invalidUrl.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('requires HTTPS for the internal API in production', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ success: true }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('API_INTERNAL_URL', 'http://api.internal:3001');

    const insecure = await proxyToApi(
      new Request('https://web.example.test/api/auth/me'),
      ['auth', 'me'],
    );
    expect(insecure.status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();

    vi.stubEnv('API_INTERNAL_URL', 'https://api.internal:3001');
    const secure = await proxyToApi(
      new Request('https://web.example.test/api/auth/me'),
      ['auth', 'me'],
    );
    expect(secure.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('maps upstream timeout to a generic gateway timeout without retry', async () => {
    const fetchMock = vi.fn(async () => {
      throw new DOMException('upstream timeout', 'TimeoutError');
    });
    vi.stubGlobal('fetch', fetchMock);

    const response = await proxyToApi(
      new Request('https://web.example.test/api/auth/me'),
      ['auth', 'me'],
    );
    expect(response.status).toBe(504);
    await expect(response.json()).resolves.toEqual({
      message: 'The API did not respond within the allowed time.',
    });
    expect(fetchMock).toHaveBeenCalledOnce();
  });
  it('exposes only the contract and payment lifecycle routes', async () => {
    const fetchMock = createFetchMock(
      () => new Response(JSON.stringify({ success: true }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const contractId = '123e4567-e89b-42d3-a456-426614174000';
    const paymentId = '123e4567-e89b-42d3-a456-426614174001';
    const attemptId = '123e4567-e89b-42d3-a456-426614174002';

    const list = await proxyToApi(
      new Request('https://web.example.test/api/contracts/mine'),
      ['contracts', 'mine'],
    );
    const complete = await proxyToApi(
      new Request(
        `https://web.example.test/api/contracts/${contractId}/service-completed`,
        { method: 'POST', body: '{}' },
      ),
      ['contracts', contractId, 'service-completed'],
    );
    const createAttempt = await proxyToApi(
      new Request(
        `https://web.example.test/api/contracts/${contractId}/payments/INITIAL/attempts`,
        { method: 'POST', body: JSON.stringify({ method: 'PIX' }) },
      ),
      ['contracts', contractId, 'payments', 'INITIAL', 'attempts'],
    );
    const approve = await proxyToApi(
      new Request(
        `https://web.example.test/api/payments/${paymentId}/attempts/${attemptId}/simulate-approval`,
        { method: 'POST', body: '{}' },
      ),
      ['payments', paymentId, 'attempts', attemptId, 'simulate-approval'],
    );

    expect(list.status).toBe(200);
    expect(complete.status).toBe(200);
    expect(createAttempt.status).toBe(200);
    expect(approve.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(4);

    const unsupported = await proxyToApi(
      new Request(
        `https://web.example.test/api/payments/${paymentId}/attempts/${attemptId}/simulate-approval`,
      ),
      ['payments', paymentId, 'attempts', attemptId, 'simulate-approval'],
    );
    expect(unsupported.status).toBe(405);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });
});

describe('notification BFF routes', () => {
  it('allows only the documented notification methods and paths', async () => {
    const fetchMock = createFetchMock(
      () => new Response(JSON.stringify({ items: [] }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const notificationId = '123e4567-e89b-42d3-a456-426614174000';

    const list = await proxyToApi(
      new Request('https://web.example.test/api/notifications?page=1'),
      ['notifications'],
    );
    expect(list.status).toBe(200);

    const count = await proxyToApi(
      new Request('https://web.example.test/api/notifications/unread-count'),
      ['notifications', 'unread-count'],
    );
    expect(count.status).toBe(200);

    const read = await proxyToApi(
      new Request(
        `https://web.example.test/api/notifications/${notificationId}/read`,
        { method: 'PATCH' },
      ),
      ['notifications', notificationId, 'read'],
    );
    expect(read.status).toBe(200);

    const readAll = await proxyToApi(
      new Request('https://web.example.test/api/notifications/read-all', {
        method: 'POST',
      }),
      ['notifications', 'read-all'],
    );
    expect(readAll.status).toBe(200);

    const unsupported = await proxyToApi(
      new Request(
        `https://web.example.test/api/notifications/${notificationId}/read`,
        { method: 'DELETE' },
      ),
      ['notifications', notificationId, 'read'],
    );
    expect(unsupported.status).toBe(405);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });
});
