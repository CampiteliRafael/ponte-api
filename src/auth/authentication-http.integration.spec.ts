import { randomBytes, randomUUID } from 'node:crypto';
import { request as httpRequest } from 'node:http';
import type { AddressInfo } from 'node:net';
import { config as loadEnv } from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { NestFactory } from '@nestjs/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import { createAuthSecurityMiddleware } from './auth-security.middleware.js';
import { createClientIpMiddleware } from './client-ip.middleware.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PasswordHasherService } from './password-hasher.service.js';
import { SessionService } from './session.service.js';
import { createInternalApiAuthMiddleware } from './internal-api-auth.middleware.js';
import { ProgressiveLoginDelayService } from './progressive-login-delay.service.js';

const envPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../../../.env',
);
loadEnv({ path: envPath });

const developmentDatabaseUrl = process.env.DATABASE_URL;
const testDatabaseUrl = process.env.DATABASE_URL_TEST;
const testId = randomUUID();
const email = `auth-http-${testId}@example.test`;
const origin = 'http://localhost:3000';
const hmacVersion = `http-test-${testId.slice(0, 8)}`;
const internalApiSecret = randomBytes(32).toString('base64');

async function apiFetch(
  url: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('X-Internal-Api-Key', internalApiSecret);
  return fetch(url, { ...init, headers });
}

function cookiePair(setCookie: string[], name: string): string {
  const cookie = setCookie.find((value) => value.startsWith(`${name}=`));
  if (!cookie) throw new Error(`Expected ${name} cookie.`);
  return cookie.split(';', 1)[0]!;
}

function cookieValue(cookie: string): string {
  return cookie.slice(cookie.indexOf('=') + 1);
}

describe.skipIf(!testDatabaseUrl)('authentication HTTP integration', () => {
  let app: NestExpressApplication | undefined;
  let baseUrl: string;
  let originalDatabaseUrl: string | undefined;
  let originalInternalApiSecret: string | undefined;
  const originalHmacEnvironment: Record<string, string | undefined> = {};

  beforeAll(async () => {
    if (!testDatabaseUrl || !developmentDatabaseUrl) {
      throw new Error(
        'DATABASE_URL and DATABASE_URL_TEST are required for HTTP integration tests.',
      );
    }

    const developmentDatabase = new URL(developmentDatabaseUrl);
    const testDatabase = new URL(testDatabaseUrl);
    const localHosts = new Set(['localhost', '127.0.0.1', '::1']);
    const sameHost =
      developmentDatabase.hostname === testDatabase.hostname ||
      (localHosts.has(developmentDatabase.hostname) &&
        localHosts.has(testDatabase.hostname));
    const samePort =
      (developmentDatabase.port || '5432') === (testDatabase.port || '5432');

    if (
      sameHost &&
      samePort &&
      developmentDatabase.pathname === testDatabase.pathname
    ) {
      throw new Error(
        'DATABASE_URL_TEST must point to a database separate from DATABASE_URL.',
      );
    }

    originalDatabaseUrl = process.env.DATABASE_URL;
    originalInternalApiSecret = process.env.API_INTERNAL_SHARED_SECRET;
    process.env.API_INTERNAL_SHARED_SECRET = internalApiSecret;
    process.env.DATABASE_URL = testDatabaseUrl;
    for (const key of [
      'AUTH_IDENTIFIER_HMAC_ACTIVE_VERSION',
      'AUTH_IDENTIFIER_HMAC_ACTIVE_KEY_BASE64',
      'AUTH_IDENTIFIER_HMAC_PREVIOUS_VERSION',
      'AUTH_IDENTIFIER_HMAC_PREVIOUS_KEY_BASE64',
    ]) {
      originalHmacEnvironment[key] = process.env[key];
    }
    process.env.AUTH_IDENTIFIER_HMAC_ACTIVE_VERSION = hmacVersion;
    process.env.AUTH_IDENTIFIER_HMAC_ACTIVE_KEY_BASE64 =
      randomBytes(32).toString('base64');
    delete process.env.AUTH_IDENTIFIER_HMAC_PREVIOUS_VERSION;
    delete process.env.AUTH_IDENTIFIER_HMAC_PREVIOUS_KEY_BASE64;

    app = await NestFactory.create<NestExpressApplication>(AppModule, {
      logger: ['error'],
      abortOnError: false,
      bodyParser: false,
    });
    app.use(createInternalApiAuthMiddleware(internalApiSecret));
    app.useBodyParser('json', { limit: '1mb' });
    app.use(createClientIpMiddleware([]));
    app.use(createAuthSecurityMiddleware([origin]));
    app.enableCors({
      origin: [origin],
      credentials: true,
      allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
    });
    app.setGlobalPrefix('api/v1');
    await app.listen(0, '127.0.0.1');
    const address = app.getHttpServer().address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}/api/v1`;
  }, 30_000);

  afterAll(async () => {
    if (app) {
      const prisma = app.get(PrismaService);
      const user = await prisma.user.findUnique({
        where: { emailNormalized: email },
        select: { id: true },
      });
      if (user) {
        await prisma.sessionAuditEvent.deleteMany({
          where: { userId: user.id },
        });
        await prisma.session.deleteMany({ where: { userId: user.id } });
        await prisma.clientProfile.deleteMany({ where: { userId: user.id } });
        await prisma.user.delete({ where: { id: user.id } });
      }

      const states = await prisma.authAttemptState.findMany({
        where: { identifierVersion: hmacVersion },
        select: { id: true },
      });
      const stateIds = states.map((state) => state.id);
      if (stateIds.length > 0) {
        await prisma.securityAlert.deleteMany({
          where: { identifierVersion: hmacVersion },
        });
        await prisma.authAttemptEvent.deleteMany({
          where: { stateId: { in: stateIds } },
        });
        await prisma.authAttemptState.deleteMany({
          where: { id: { in: stateIds } },
        });
      }
      await app.close();
    }

    for (const [key, value] of Object.entries(originalHmacEnvironment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    if (originalInternalApiSecret === undefined) {
      delete process.env.API_INTERNAL_SHARED_SECRET;
    } else {
      process.env.API_INTERNAL_SHARED_SECRET = originalInternalApiSecret;
    }
    if (originalDatabaseUrl) {
      process.env.DATABASE_URL = originalDatabaseUrl;
    } else {
      delete process.env.DATABASE_URL;
    }
  });

  it('allows administrators to browse paginated security alerts without raw identifiers', async () => {
    if (!app) throw new Error('HTTP integration app is unavailable.');
    const prisma = app.get(PrismaService);
    const hasher = app.get(PasswordHasherService);
    const sessions = app.get(SessionService);
    const suffix = randomUUID();
    const email = `alert-admin-${suffix}@example.test`;
    const clientEmail = `alert-client-${suffix}@example.test`;
    const password = 'synthetic-alert-admin-password';
    const [user, client] = await Promise.all([
      prisma.user.create({
        data: {
          fullName: 'Security Alert Admin',
          email,
          emailNormalized: email,
          passwordHash: await hasher.hash(password),
          role: 'ADMIN',
        },
      }),
      prisma.user.create({
        data: {
          fullName: 'Security Alert Client',
          email: clientEmail,
          emailNormalized: clientEmail,
          passwordHash: '$argon2id$synthetic-integration-hash',
          role: 'CLIENT',
        },
      }),
    ]);
    const clientSession = await sessions.create(client.id);
    const triggerIds = [randomUUID(), randomUUID(), randomUUID()];
    const digestValues = [
      randomBytes(32).toString('hex'),
      randomBytes(32).toString('hex'),
      randomBytes(32).toString('hex'),
    ];
    const now = new Date();
    try {
      await prisma.securityAlert.createMany({
        data: [
          {
            identifierType: 'ACCOUNT',
            identifierVersion: hmacVersion,
            identifierDigest: digestValues[0]!,
            alertType: 'FAILED_LOGIN_10_IN_15_MINUTES',
            priority: 'HIGH',
            triggerEventId: triggerIds[0]!,
            windowStartedAt: new Date(now.getTime() - 15 * 60_000),
            windowEndedAt: now,
            failedAttemptCount: 10,
            triggeredAt: now,
          },
          {
            identifierType: 'IP',
            identifierVersion: hmacVersion,
            identifierDigest: digestValues[1]!,
            alertType: 'FAILED_LOGIN_10_IN_15_MINUTES',
            priority: 'HIGH',
            triggerEventId: triggerIds[1]!,
            windowStartedAt: new Date(now.getTime() - 15 * 60_000),
            windowEndedAt: new Date(now.getTime() - 1_000),
            failedAttemptCount: 12,
            triggeredAt: new Date(now.getTime() - 1_000),
          },
          {
            identifierType: 'ACCOUNT',
            identifierVersion: hmacVersion,
            identifierDigest: digestValues[2]!,
            alertType: 'FAILED_LOGIN_5_IN_5_MINUTES',
            priority: 'STANDARD',
            triggerEventId: triggerIds[2]!,
            windowStartedAt: new Date(now.getTime() - 5 * 60_000),
            windowEndedAt: new Date(now.getTime() - 2_000),
            failedAttemptCount: 5,
            triggeredAt: new Date(now.getTime() - 2_000),
          },
        ],
      });

      const csrfResponse = await apiFetch(`${baseUrl}/auth/csrf`);
      const csrfPayload = (await csrfResponse.json()) as { csrfToken: string };
      const csrfCookie = cookiePair(
        csrfResponse.headers.getSetCookie(),
        'ponte_csrf',
      );
      const loginResponse = await apiFetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: {
          Origin: origin,
          Cookie: csrfCookie,
          'X-CSRF-Token': csrfPayload.csrfToken,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email, password }),
      });
      expect(loginResponse.status).toBe(200);
      const sessionCookie = cookiePair(
        loginResponse.headers.getSetCookie(),
        'ponte_session',
      );

      const firstPageResponse = await apiFetch(
        `${baseUrl}/admin/security/alerts?priority=HIGH&limit=1`,
        { headers: { Cookie: sessionCookie } },
      );
      expect(firstPageResponse.status).toBe(200);
      expect(firstPageResponse.headers.get('cache-control')).toBe('no-store');
      const firstPage = (await firstPageResponse.json()) as {
        alerts: Array<Record<string, unknown>>;
        nextCursor: string | null;
      };
      expect(firstPage.alerts).toHaveLength(1);
      expect(firstPage.alerts[0]).toMatchObject({
        priority: 'HIGH',
        alertType: 'FAILED_LOGIN_10_IN_15_MINUTES',
      });
      expect(firstPage.nextCursor).toBeTruthy();
      expect(firstPage.alerts[0]).not.toHaveProperty('identifierDigest');

      const secondPageResponse = await apiFetch(
        `${baseUrl}/admin/security/alerts?priority=HIGH&limit=1` +
          `&cursor=${firstPage.nextCursor}`,
        { headers: { Cookie: sessionCookie } },
      );
      expect(secondPageResponse.status).toBe(200);
      const secondPage = (await secondPageResponse.json()) as {
        alerts: Array<Record<string, unknown>>;
        nextCursor: string | null;
      };
      expect(secondPage.alerts).toHaveLength(1);
      expect(secondPage.alerts[0]?.id).not.toBe(firstPage.alerts[0]?.id);
      expect(secondPage.nextCursor).toBeNull();

      const mismatchedCursorResponse = await apiFetch(
        `${baseUrl}/admin/security/alerts?priority=STANDARD` +
          `&cursor=${firstPage.nextCursor}`,
        { headers: { Cookie: sessionCookie } },
      );
      expect(mismatchedCursorResponse.status).toBe(404);

      const clientResponse = await apiFetch(
        `${baseUrl}/admin/security/alerts`,
        {
          headers: {
            Cookie: `ponte_session=${clientSession.cookieValue}`,
          },
        },
      );
      expect(clientResponse.status).toBe(403);
    } finally {
      await prisma.sessionAuditEvent.deleteMany({
        where: { userId: { in: [user.id, client.id] } },
      });
      await prisma.securityAlert.deleteMany({
        where: { triggerEventId: { in: triggerIds } },
      });
      await prisma.session.deleteMany({
        where: { userId: { in: [user.id, client.id] } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: [user.id, client.id] } },
      });
    }
  }, 30_000);

  it('rejects direct API requests without the internal BFF credential', async () => {
    const missing = await fetch(`${baseUrl}/auth/csrf`);
    expect(missing.status).toBe(403);

    const invalid = await fetch(`${baseUrl}/auth/csrf`, {
      headers: { 'X-Internal-Api-Key': 'invalid-internal-credential' },
    });
    expect(invalid.status).toBe(403);
  });

  it('registers, logs in, reads the session and logs out over HTTP', async () => {
    const csrfResponse = await apiFetch(`${baseUrl}/auth/csrf`);
    expect(csrfResponse.status).toBe(200);
    const csrfPayload = (await csrfResponse.json()) as { csrfToken: string };
    const preAuthCookie = cookiePair(
      csrfResponse.headers.getSetCookie(),
      'ponte_csrf',
    );

    const registrationResponse = await apiFetch(`${baseUrl}/auth/register`, {
      method: 'POST',
      headers: {
        Origin: origin,
        Cookie: preAuthCookie,
        'X-CSRF-Token': csrfPayload.csrfToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        role: 'CLIENT',
        fullName: 'HTTP Integration Client',
        email,
        password: 'synthetic-http-password',
      }),
    });
    expect(registrationResponse.status).toBe(201);
    const registration = (await registrationResponse.json()) as {
      user: { id: string; emailVerifiedAt: string | null };
    };
    expect(registration.user.emailVerifiedAt).toBeNull();

    const loginResponse = await apiFetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: {
        Origin: origin,
        Cookie: preAuthCookie,
        'X-CSRF-Token': csrfPayload.csrfToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password: 'synthetic-http-password' }),
    });
    expect(loginResponse.status).toBe(200);
    const loginPayload = (await loginResponse.json()) as {
      user: { id: string; emailVerifiedAt: string | null };
    };
    expect(loginPayload.user.id).toBe(registration.user.id);
    expect(loginPayload.user.emailVerifiedAt).toBeNull();

    const setCookies = loginResponse.headers.getSetCookie();
    const sessionCookie = cookiePair(setCookies, 'ponte_session');
    const csrfCookie = cookiePair(setCookies, 'ponte_csrf');
    const sessionSetCookie = setCookies.find((value) =>
      value.startsWith('ponte_session='),
    );
    const csrfSetCookie = setCookies.find((value) =>
      value.startsWith('ponte_csrf='),
    );
    expect(sessionSetCookie).toContain('HttpOnly');
    expect(sessionSetCookie).toContain('SameSite=Lax');
    expect(sessionSetCookie).toContain('Path=/');
    expect(sessionSetCookie).not.toContain('Domain=');
    expect(csrfSetCookie).not.toContain('HttpOnly');
    expect(csrfSetCookie).toContain('SameSite=Lax');
    expect(csrfSetCookie).toContain('Path=/');
    expect(csrfSetCookie).not.toContain('Domain=');

    const authenticatedCookie = `${sessionCookie}; ${csrfCookie}`;
    const csrfRefreshResponse = await apiFetch(`${baseUrl}/auth/csrf`, {
      headers: { Cookie: authenticatedCookie },
    });
    expect(csrfRefreshResponse.status).toBe(200);
    const refreshedCsrf = (await csrfRefreshResponse.json()) as {
      csrfToken: string;
    };
    expect(refreshedCsrf.csrfToken).toBe(cookieValue(csrfCookie));
    expect(
      cookiePair(csrfRefreshResponse.headers.getSetCookie(), 'ponte_session'),
    ).toBe(sessionCookie);

    const secondLoginResponse = await apiFetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: {
        Origin: origin,
        Cookie: authenticatedCookie,
        'X-CSRF-Token': cookieValue(csrfCookie),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, password: 'synthetic-http-password' }),
    });
    expect(secondLoginResponse.status).toBe(200);
    const secondSessionCookie = cookiePair(
      secondLoginResponse.headers.getSetCookie(),
      'ponte_session',
    );

    const meResponse = await apiFetch(`${baseUrl}/auth/me`, {
      headers: { Cookie: authenticatedCookie },
    });
    expect(meResponse.status).toBe(200);
    const mePayload = (await meResponse.json()) as {
      user: { id: string; email: string };
    };
    expect(mePayload.user).toMatchObject({
      id: registration.user.id,
      email,
    });

    const forgedCsrfResponse = await apiFetch(`${baseUrl}/auth/logout`, {
      method: 'POST',
      headers: {
        Origin: origin,
        Cookie: `${sessionCookie}; ponte_csrf=forged-token`,
        'X-CSRF-Token': 'forged-token',
      },
    });
    expect(forgedCsrfResponse.status).toBe(403);

    const closeOthersResponse = await apiFetch(
      `${baseUrl}/auth/sessions/close-others`,
      {
        method: 'POST',
        headers: {
          Origin: origin,
          Cookie: authenticatedCookie,
          'X-CSRF-Token': cookieValue(csrfCookie),
        },
      },
    );
    expect(closeOthersResponse.status).toBe(200);
    await expect(closeOthersResponse.json()).resolves.toEqual({
      closedCount: 1,
    });

    const closedSessionResponse = await apiFetch(`${baseUrl}/auth/me`, {
      headers: { Cookie: secondSessionCookie },
    });
    expect(closedSessionResponse.status).toBe(401);

    const logoutResponse = await apiFetch(`${baseUrl}/auth/logout`, {
      method: 'POST',
      headers: {
        Origin: origin,
        Cookie: authenticatedCookie,
        'X-CSRF-Token': cookieValue(csrfCookie),
      },
    });
    expect(logoutResponse.status).toBe(200);
    await expect(logoutResponse.json()).resolves.toEqual({ success: true });

    const afterLogout = await apiFetch(`${baseUrl}/auth/me`, {
      headers: { Cookie: sessionCookie },
    });
    expect(afterLogout.status).toBe(401);
  });

  it('allows ADMIN/SUPER_ADMIN to audit client account block/unblock', async () => {
    if (!app) throw new Error('HTTP integration app is unavailable.');
    const prisma = app.get(PrismaService);
    const hasher = app.get(PasswordHasherService);
    const sessions = app.get(SessionService);
    const suffix = randomUUID();
    const adminEmail = `admin-${suffix}@example.test`;
    const targetEmail = `target-${suffix}@example.test`;
    const otherAdminEmail = `other-admin-${suffix}@example.test`;
    const nonAdminEmail = `non-admin-${suffix}@example.test`;
    const passwordHash = await hasher.hash('synthetic-admin-password');
    const [admin, target, otherAdmin, nonAdmin] = await Promise.all([
      prisma.user.create({
        data: {
          fullName: 'Integration Admin',
          email: adminEmail,
          emailNormalized: adminEmail,
          passwordHash,
          role: 'ADMIN',
        },
      }),
      prisma.user.create({
        data: {
          fullName: 'Integration Target',
          email: targetEmail,
          emailNormalized: targetEmail,
          passwordHash,
          role: 'CLIENT',
        },
      }),
      prisma.user.create({
        data: {
          fullName: 'Integration Other Admin',
          email: otherAdminEmail,
          emailNormalized: otherAdminEmail,
          passwordHash,
          role: 'SUPER_ADMIN',
        },
      }),
      prisma.user.create({
        data: {
          fullName: 'Integration Non Admin',
          email: nonAdminEmail,
          emailNormalized: nonAdminEmail,
          passwordHash,
          role: 'CLIENT',
        },
      }),
    ]);
    let targetSession:
      Awaited<ReturnType<SessionService['create']>> | undefined;
    try {
      targetSession = await sessions.create(target.id);
      const csrfResponse = await apiFetch(`${baseUrl}/auth/csrf`);
      const csrfPayload = (await csrfResponse.json()) as { csrfToken: string };
      const preAuthCookie = cookiePair(
        csrfResponse.headers.getSetCookie(),
        'ponte_csrf',
      );
      const loginResponse = await apiFetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: {
          Origin: origin,
          Cookie: preAuthCookie,
          'X-CSRF-Token': csrfPayload.csrfToken,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: adminEmail,
          password: 'synthetic-admin-password',
        }),
      });
      expect(loginResponse.status).toBe(200);
      const adminCookies = loginResponse.headers.getSetCookie();
      const sessionCookie = cookiePair(adminCookies, 'ponte_session');
      const csrfCookie = cookiePair(adminCookies, 'ponte_csrf');
      const authenticatedCookie = `${sessionCookie}; ${csrfCookie}`;
      const csrfToken = cookieValue(csrfCookie);

      const blockResponse = await apiFetch(
        `${baseUrl}/admin/accounts/${target.id}/block`,
        {
          method: 'POST',
          headers: {
            Origin: origin,
            Cookie: authenticatedCookie,
            'X-CSRF-Token': csrfToken,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ reason: 'Confirmed policy violation' }),
        },
      );
      expect(blockResponse.status).toBe(200);
      await expect(blockResponse.json()).resolves.toMatchObject({
        status: 'ADMIN_BLOCKED',
        revokedSessions: 1,
      });
      await expect(
        sessions.validateAndTouch(targetSession.cookieValue),
      ).resolves.toBeNull();

      const duplicateBlock = await apiFetch(
        `${baseUrl}/admin/accounts/${target.id}/block`,
        {
          method: 'POST',
          headers: {
            Origin: origin,
            Cookie: authenticatedCookie,
            'X-CSRF-Token': csrfToken,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ reason: 'Repeated block must conflict' }),
        },
      );
      expect(duplicateBlock.status).toBe(409);

      const blockedLogin = await apiFetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: {
          Origin: origin,
          Cookie: authenticatedCookie,
          'X-CSRF-Token': csrfToken,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: targetEmail,
          password: 'synthetic-admin-password',
        }),
      });
      expect(blockedLogin.status).toBe(403);
      await expect(blockedLogin.json()).resolves.toMatchObject({
        message:
          'Esta conta está temporariamente indisponível. Entre em contato com o suporte.',
      });

      const unblockResponse = await apiFetch(
        `${baseUrl}/admin/accounts/${target.id}/unblock`,
        {
          method: 'POST',
          headers: {
            Origin: origin,
            Cookie: authenticatedCookie,
            'X-CSRF-Token': csrfToken,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ reason: 'Appeal reviewed and accepted' }),
        },
      );
      expect(unblockResponse.status).toBe(200);
      await expect(unblockResponse.json()).resolves.toMatchObject({
        status: 'ACTIVE',
        revokedSessions: 0,
      });
      await expect(
        sessions.validateAndTouch(targetSession.cookieValue),
      ).resolves.toBeNull();

      const duplicateUnblock = await apiFetch(
        `${baseUrl}/admin/accounts/${target.id}/unblock`,
        {
          method: 'POST',
          headers: {
            Origin: origin,
            Cookie: authenticatedCookie,
            'X-CSRF-Token': csrfToken,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ reason: 'Repeated unblock must conflict' }),
        },
      );
      expect(duplicateUnblock.status).toBe(409);

      const nonAdminCsrf = await apiFetch(`${baseUrl}/auth/csrf`);
      const nonAdminCsrfPayload = (await nonAdminCsrf.json()) as {
        csrfToken: string;
      };
      const nonAdminPreAuthCookie = cookiePair(
        nonAdminCsrf.headers.getSetCookie(),
        'ponte_csrf',
      );
      const nonAdminLogin = await apiFetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: {
          Origin: origin,
          Cookie: nonAdminPreAuthCookie,
          'X-CSRF-Token': nonAdminCsrfPayload.csrfToken,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: nonAdminEmail,
          password: 'synthetic-admin-password',
        }),
      });
      expect(nonAdminLogin.status).toBe(200);
      const nonAdminCookies = nonAdminLogin.headers.getSetCookie();
      const nonAdminSessionCookie = cookiePair(
        nonAdminCookies,
        'ponte_session',
      );
      const nonAdminCsrfCookie = cookiePair(nonAdminCookies, 'ponte_csrf');
      const nonAdminBlock = await apiFetch(
        `${baseUrl}/admin/accounts/${target.id}/block`,
        {
          method: 'POST',
          headers: {
            Origin: origin,
            Cookie: `${nonAdminSessionCookie}; ${nonAdminCsrfCookie}`,
            'X-CSRF-Token': cookieValue(nonAdminCsrfCookie),
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ reason: 'Client cannot block accounts' }),
        },
      );
      expect(nonAdminBlock.status).toBe(403);

      const superAdminLogin = await apiFetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: {
          Origin: origin,
          Cookie: preAuthCookie,
          'X-CSRF-Token': csrfPayload.csrfToken,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: otherAdminEmail,
          password: 'synthetic-admin-password',
        }),
      });
      expect(superAdminLogin.status).toBe(200);
      const superAdminCookies = superAdminLogin.headers.getSetCookie();
      const superAdminSessionCookie = cookiePair(
        superAdminCookies,
        'ponte_session',
      );
      const superAdminCsrfCookie = cookiePair(superAdminCookies, 'ponte_csrf');
      const superAdminCookie = `${superAdminSessionCookie}; ${superAdminCsrfCookie}`;
      const superAdminCsrf = cookieValue(superAdminCsrfCookie);

      const superAdminBlock = await apiFetch(
        `${baseUrl}/admin/accounts/${target.id}/block`,
        {
          method: 'POST',
          headers: {
            Origin: origin,
            Cookie: superAdminCookie,
            'X-CSRF-Token': superAdminCsrf,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ reason: 'Super admin security review' }),
        },
      );
      expect(superAdminBlock.status).toBe(200);

      const superAdminUnblock = await apiFetch(
        `${baseUrl}/admin/accounts/${target.id}/unblock`,
        {
          method: 'POST',
          headers: {
            Origin: origin,
            Cookie: superAdminCookie,
            'X-CSRF-Token': superAdminCsrf,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ reason: 'Super admin review completed' }),
        },
      );
      expect(superAdminUnblock.status).toBe(200);

      const audit = await prisma.accountAdminAudit.findMany({
        where: { targetUserId: target.id },
        orderBy: { createdAt: 'asc' },
      });
      expect(audit).toHaveLength(4);
      expect(audit.map((entry) => entry.action)).toEqual([
        'ADMIN_BLOCK',
        'ADMIN_UNBLOCK',
        'ADMIN_BLOCK',
        'ADMIN_UNBLOCK',
      ]);
      expect(audit.map((entry) => entry.reason)).toEqual([
        'Confirmed policy violation',
        'Appeal reviewed and accepted',
        'Super admin security review',
        'Super admin review completed',
      ]);
      expect(audit.map((entry) => entry.actorId)).toEqual([
        admin.id,
        admin.id,
        otherAdmin.id,
        otherAdmin.id,
      ]);

      const cannotBlockAdmin = await apiFetch(
        `${baseUrl}/admin/accounts/${otherAdmin.id}/block`,
        {
          method: 'POST',
          headers: {
            Origin: origin,
            Cookie: authenticatedCookie,
            'X-CSRF-Token': csrfToken,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ reason: 'Attempt to block admin' }),
        },
      );
      expect(cannotBlockAdmin.status).toBe(403);
    } finally {
      await prisma.accountAdminAudit.deleteMany({
        where: {
          OR: [
            {
              actorId: {
                in: [admin.id, target.id, otherAdmin.id, nonAdmin.id],
              },
            },
            {
              targetUserId: {
                in: [admin.id, target.id, otherAdmin.id, nonAdmin.id],
              },
            },
          ],
        },
      });
      await prisma.sessionAuditEvent.deleteMany({
        where: {
          userId: { in: [admin.id, target.id, otherAdmin.id, nonAdmin.id] },
        },
      });
      await prisma.session.deleteMany({
        where: {
          userId: { in: [admin.id, target.id, otherAdmin.id, nonAdmin.id] },
        },
      });
      await prisma.user.deleteMany({
        where: {
          id: { in: [admin.id, target.id, otherAdmin.id, nonAdmin.id] },
        },
      });
    }
  }, 30_000);

  it('rejects state-changing requests without an allowed Origin and CSRF token', async () => {
    const response = await apiFetch(`${baseUrl}/auth/logout`, {
      method: 'POST',
      headers: {
        Origin: 'https://attacker.example',
        'Content-Type': 'application/json',
      },
    });
    expect(response.status).toBe(403);

    const mismatchedCsrfResponse = await apiFetch(`${baseUrl}/auth/logout`, {
      method: 'POST',
      headers: {
        Origin: origin,
        Cookie: 'ponte_csrf=cookie-value',
        'X-CSRF-Token': 'different-header-value',
      },
    });
    expect(mismatchedCsrfResponse.status).toBe(403);
  });
  it('cancels a pending progressive login delay when the HTTP client disconnects', async () => {
    if (!app) throw new Error('HTTP integration app is unavailable.');
    const delayService = app.get(ProgressiveLoginDelayService);
    const csrfResponse = await apiFetch(`${baseUrl}/auth/csrf`);
    expect(csrfResponse.status).toBe(200);
    const csrfPayload = (await csrfResponse.json()) as { csrfToken: string };
    const csrfCookie = cookiePair(
      csrfResponse.headers.getSetCookie(),
      'ponte_csrf',
    );
    const requestEmail = `disconnect-${testId}@example.test`;
    let cancelledPendingRequest = false;

    for (let attempt = 0; attempt < 8; attempt += 1) {
      const pendingBefore = delayService.pendingCount;
      let responseStatus: number | undefined;
      let intentionallyDestroyed = false;
      let resolveResponse!: () => void;
      let rejectResponse!: (error: Error) => void;
      const responseFinished = new Promise<void>((resolve, reject) => {
        resolveResponse = resolve;
        rejectResponse = reject;
      });
      const request = httpRequest(
        new URL(`${baseUrl}/auth/login`),
        {
          method: 'POST',
          headers: {
            'X-Internal-Api-Key': internalApiSecret,
            Origin: origin,
            Cookie: csrfCookie,
            'X-CSRF-Token': csrfPayload.csrfToken,
            'Content-Type': 'application/json',
          },
        },
        (response) => {
          responseStatus = response.statusCode;
          response.resume();
          response.once('end', resolveResponse);
        },
      );
      request.once('error', (error: Error) => {
        if (intentionallyDestroyed) resolveResponse();
        else rejectResponse(error);
      });
      request.end(
        JSON.stringify({
          email: requestEmail,
          password: 'synthetic-invalid-password',
        }),
      );

      for (
        let poll = 0;
        poll < 150 &&
        delayService.pendingCount === pendingBefore &&
        responseStatus === undefined;
        poll += 1
      ) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      if (delayService.pendingCount > pendingBefore) {
        intentionallyDestroyed = true;
        request.destroy();
        for (
          let poll = 0;
          poll < 200 && delayService.pendingCount > pendingBefore;
          poll += 1
        ) {
          await new Promise((resolve) => setTimeout(resolve, 10));
        }
        expect(delayService.pendingCount).toBe(pendingBefore);
        cancelledPendingRequest = true;
        break;
      }
      await responseFinished;
      expect(responseStatus).toBe(401);
    }

    expect(cancelledPendingRequest).toBe(true);
  }, 30_000);
});
