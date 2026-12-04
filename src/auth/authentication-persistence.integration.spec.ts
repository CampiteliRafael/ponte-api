import { randomBytes, randomUUID } from 'node:crypto';
import { config as loadEnv } from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthAttemptTransactionService } from './auth-attempt-transaction.service.js';
import { AuthAttemptStateService } from './auth-attempt-state.service.js';
import { SessionService } from './session.service.js';
import { AuthRetentionService } from './auth-retention.service.js';
import { Argon2AdmissionService } from './argon2-admission.service.js';
import { AuthIdentifierService } from './auth-identifier.service.js';
import { AuthService } from './auth.service.js';
import { AccountStatusService } from '../users/account-status.service.js';
import { PasswordHasherService } from './password-hasher.service.js';
import { ProgressiveLoginDelayService } from './progressive-login-delay.service.js';
import 'reflect-metadata';

const envPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../../../.env',
);
loadEnv({ path: envPath });

const developmentDatabaseUrl = process.env.DATABASE_URL;
const testDatabaseUrl = process.env.DATABASE_URL_TEST;
const testPrefix = `task016-${randomUUID()}`;

describe.skipIf(!testDatabaseUrl)(
  'authentication persistence integration',
  () => {
    let prisma: PrismaService | undefined;
    let attemptStateService: AuthAttemptStateService | undefined;
    let sessionService: SessionService | undefined;
    let retentionService: AuthRetentionService | undefined;
    let accountStatusService: AccountStatusService | undefined;
    let admission: Argon2AdmissionService | undefined;
    let passwordHasher: PasswordHasherService | undefined;
    let authService: AuthService | undefined;
    let authIdentifiers: AuthIdentifierService | undefined;
    const originalHmacEnvironment: Record<string, string | undefined> = {};
    let originalDatabaseUrl: string | undefined;
    let userId: string | undefined;
    const stateIds: string[] = [];
    const sessionIds: string[] = [];
    const eventIds: string[] = [];
    const alertIds: string[] = [];

    beforeAll(async () => {
      originalDatabaseUrl = process.env.DATABASE_URL;

      if (!testDatabaseUrl || !developmentDatabaseUrl) {
        throw new Error(
          'DATABASE_URL and DATABASE_URL_TEST are required for integration tests.',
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

      process.env.DATABASE_URL = testDatabaseUrl;
      prisma = new PrismaService();
      await prisma.$connect();
      attemptStateService = new AuthAttemptStateService(
        new AuthAttemptTransactionService(prisma),
      );
      sessionService = new SessionService(prisma);
      retentionService = new AuthRetentionService(prisma);
      accountStatusService = new AccountStatusService(prisma);

      for (const key of [
        'AUTH_IDENTIFIER_HMAC_ACTIVE_VERSION',
        'AUTH_IDENTIFIER_HMAC_ACTIVE_KEY_BASE64',
        'AUTH_IDENTIFIER_HMAC_PREVIOUS_VERSION',
        'AUTH_IDENTIFIER_HMAC_PREVIOUS_KEY_BASE64',
      ]) {
        originalHmacEnvironment[key] = process.env[key];
      }
      process.env.AUTH_IDENTIFIER_HMAC_ACTIVE_VERSION = 'integration-v1';
      process.env.AUTH_IDENTIFIER_HMAC_ACTIVE_KEY_BASE64 =
        randomBytes(32).toString('base64');
      delete process.env.AUTH_IDENTIFIER_HMAC_PREVIOUS_VERSION;
      delete process.env.AUTH_IDENTIFIER_HMAC_PREVIOUS_KEY_BASE64;

      admission = new Argon2AdmissionService();
      passwordHasher = new PasswordHasherService(admission);
      authIdentifiers = new AuthIdentifierService();
      authService = new AuthService(
        prisma,
        passwordHasher,
        authIdentifiers,
        attemptStateService,
        sessionService,
        new ProgressiveLoginDelayService(),
      );

      const user = await prisma.user.create({
        data: {
          fullName: 'Authentication Persistence Integration',
          email: `${testPrefix}@example.test`,
          emailNormalized: `${testPrefix}@example.test`,
          passwordHash: '$argon2id$synthetic-integration-hash',
          role: 'CLIENT',
        },
      });
      userId = user.id;
    }, 20_000);

    afterAll(async () => {
      if (prisma) {
        if (alertIds.length > 0) {
          await prisma.securityAlert.deleteMany({
            where: { id: { in: alertIds } },
          });
        }

        if (eventIds.length > 0) {
          await prisma.authAttemptEvent.deleteMany({
            where: { id: { in: eventIds } },
          });
        }

        if (userId) {
          await prisma.emailVerificationToken.deleteMany({
            where: { userId },
          });
          await prisma.accountAdminAudit.deleteMany({
            where: {
              OR: [{ actorId: userId }, { targetUserId: userId }],
            },
          });
          await prisma.sessionAuditEvent.deleteMany({ where: { userId } });
          await prisma.session.deleteMany({ where: { userId } });
        }

        if (sessionIds.length > 0) {
          await prisma.session.deleteMany({
            where: { id: { in: sessionIds } },
          });
        }

        if (stateIds.length > 0) {
          await prisma.authAttemptState.deleteMany({
            where: { id: { in: stateIds } },
          });
        }

        if (userId) {
          await prisma.user.delete({ where: { id: userId } });
        }

        await admission?.onModuleDestroy();
        await prisma.$disconnect();
      }

      for (const [key, value] of Object.entries(originalHmacEnvironment)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }

      if (originalDatabaseUrl) {
        process.env.DATABASE_URL = originalDatabaseUrl;
      } else {
        delete process.env.DATABASE_URL;
      }
    });

    it('authenticates an unverified user and persists successful and invalid attempts', async () => {
      if (
        !prisma ||
        !userId ||
        !authService ||
        !authIdentifiers ||
        !passwordHasher
      ) {
        throw new Error('Integration setup did not run.');
      }

      const password = 'integration-login-password';
      const passwordHash = await passwordHasher.hash(password);
      await prisma.user.update({
        where: { id: userId },
        data: { passwordHash },
      });

      const result = await authService.login(
        { email: `${testPrefix}@example.test`, password },
        '203.0.113.77',
      );
      sessionIds.push(result.session.sessionId);
      expect(result.user.emailVerifiedAt).toBeNull();
      expect(result.user.id).toBe(userId);

      const identities = [
        authIdentifiers.deriveForLookup(
          `${testPrefix}@example.test`,
          'ACCOUNT',
        ),
        authIdentifiers.deriveForLookup('203.0.113.77', 'IP'),
      ];
      const digests = identities.map((identity) => identity.active.digest);
      const states = await prisma.authAttemptState.findMany({
        where: { identifierDigest: { in: digests } },
      });
      stateIds.push(...states.map((state) => state.id));
      expect(states).toHaveLength(2);

      const firstEvents = await prisma.authAttemptEvent.findMany({
        where: { stateId: { in: states.map((state) => state.id) } },
      });
      eventIds.push(...firstEvents.map((event) => event.id));
      expect(firstEvents).toHaveLength(2);
      expect(firstEvents.every((event) => event.outcome === 'SUCCESS')).toBe(
        true,
      );
      expect(states.every((state) => state.progressionLevel === 0)).toBe(true);

      await expect(
        authService.login(
          { email: `${testPrefix}@example.test`, password: 'wrong-password' },
          '203.0.113.77',
        ),
      ).rejects.toMatchObject({ status: 401 });

      const allEvents = await prisma.authAttemptEvent.findMany({
        where: { stateId: { in: states.map((state) => state.id) } },
      });
      eventIds.push(...allEvents.map((event) => event.id));
      expect(
        allEvents.filter((event) => event.outcome === 'SUCCESS'),
      ).toHaveLength(2);
      expect(
        allEvents.filter((event) => event.outcome === 'INVALID_CREDENTIALS'),
      ).toHaveLength(2);
      const refreshedStates = await prisma.authAttemptState.findMany({
        where: { id: { in: states.map((state) => state.id) } },
      });
      expect(
        refreshedStates.every((state) => state.progressionLevel === 0),
      ).toBe(true);
      expect(
        refreshedStates.every((state) => state.lastFailureAt !== null),
      ).toBe(true);

      const activePenaltyUntil = new Date(Date.now() + 60_000);
      await prisma.authAttemptState.updateMany({
        where: { id: { in: states.map((state) => state.id) } },
        data: { progressionLevel: 2, penaltyUntil: activePenaltyUntil },
      });
      const validDuringPenalty = await authService.login(
        { email: `${testPrefix}@example.test`, password },
        '203.0.113.77',
      );
      sessionIds.push(validDuringPenalty.session.sessionId);
      expect(validDuringPenalty.user.id).toBe(userId);

      const afterValidLogin = await prisma.authAttemptState.findMany({
        where: { id: { in: states.map((state) => state.id) } },
      });
      const afterPenaltyEvents = await prisma.authAttemptEvent.findMany({
        where: { stateId: { in: states.map((state) => state.id) } },
      });
      eventIds.push(...afterPenaltyEvents.map((event) => event.id));
      expect(
        afterValidLogin.every((state) => state.progressionLevel === 2),
      ).toBe(true);
      expect(
        afterValidLogin.every(
          (state) =>
            state.penaltyUntil?.getTime() === activePenaltyUntil.getTime(),
        ),
      ).toBe(true);
    });

    it('keeps progressive failure history after a successful authentication', async () => {
      if (!prisma || !attemptStateService) {
        throw new Error('Integration setup did not run.');
      }

      const version = `success-history-${randomUUID().slice(0, 8)}`;
      const digests = [
        randomBytes(32).toString('hex'),
        randomBytes(32).toString('hex'),
      ];
      const identities = [
        {
          identifierType: 'ACCOUNT' as const,
          candidates: { active: { version, digest: digests[0]! } },
        },
        {
          identifierType: 'IP' as const,
          candidates: { active: { version, digest: digests[1]! } },
        },
      ];
      const start = new Date();
      try {
        for (let index = 0; index < 4; index += 1) {
          const result = await attemptStateService.recordInvalidAttempt(
            identities,
            randomUUID(),
            new Date(start.getTime() + index * 1_000),
          );
          expect(result.penaltyActive).toBe(false);
        }

        const beforeSuccess = await prisma.authAttemptState.findMany({
          where: { identifierVersion: version },
        });
        stateIds.push(...beforeSuccess.map((state) => state.id));
        expect(beforeSuccess).toHaveLength(2);
        const lastFailures = new Map(
          beforeSuccess.map((state) => [
            state.identifierType,
            state.lastFailureAt?.getTime(),
          ]),
        );

        await attemptStateService.recordSuccessfulAttempt(
          identities,
          randomUUID(),
          new Date(start.getTime() + 4_000),
        );

        const afterSuccess = await prisma.authAttemptState.findMany({
          where: { identifierVersion: version },
        });
        stateIds.push(...afterSuccess.map((state) => state.id));
        expect(
          afterSuccess.every(
            (state) =>
              state.lastFailureAt?.getTime() ===
              lastFailures.get(state.identifierType),
          ),
        ).toBe(true);
        expect(
          afterSuccess.every((state) => state.progressionLevel === 0),
        ).toBe(true);

        const fifthFailure = await attemptStateService.recordInvalidAttempt(
          identities,
          randomUUID(),
          new Date(start.getTime() + 5_000),
        );
        expect(fifthFailure.penaltyActive).toBe(true);
        expect(fifthFailure.penaltyUntil).toEqual(
          new Date(start.getTime() + 65_000),
        );

        const events = await prisma.authAttemptEvent.findMany({
          where: {
            stateId: { in: afterSuccess.map((state) => state.id) },
          },
        });
        eventIds.push(...events.map((event) => event.id));
        expect(
          events.filter((event) => event.outcome === 'INVALID_CREDENTIALS'),
        ).toHaveLength(10);
        expect(
          events.filter((event) => event.outcome === 'SUCCESS'),
        ).toHaveLength(2);

        const alerts = await prisma.securityAlert.findMany({
          where: {
            identifierVersion: version,
            identifierDigest: { in: digests },
          },
        });
        alertIds.push(...alerts.map((alert) => alert.id));
        expect(alerts).toHaveLength(2);
      } finally {
        const states = await prisma.authAttemptState.findMany({
          where: {
            identifierVersion: version,
            identifierDigest: { in: digests },
          },
          select: { id: true },
        });
        stateIds.push(...states.map((state) => state.id));
        const events = await prisma.authAttemptEvent.findMany({
          where: { stateId: { in: states.map((state) => state.id) } },
          select: { id: true },
        });
        eventIds.push(...events.map((event) => event.id));
        const alerts = await prisma.securityAlert.findMany({
          where: {
            identifierVersion: version,
            identifierDigest: { in: digests },
          },
          select: { id: true },
        });
        alertIds.push(...alerts.map((alert) => alert.id));
      }
    }, 30_000);

    it('resets only the progressive delay cadence after 15 quiet minutes', async () => {
      if (!prisma || !attemptStateService) {
        throw new Error('Integration setup did not run.');
      }

      const version = `delay-reset-${randomUUID().slice(0, 8)}`;
      const digests = [
        randomBytes(32).toString('hex'),
        randomBytes(32).toString('hex'),
      ];
      const now = new Date(Date.now() + 5_000);
      const quietFailureAt = new Date(now.getTime() - 16 * 60_000);
      const identities = [
        {
          identifierType: 'ACCOUNT' as const,
          candidates: { active: { version, digest: digests[0]! } },
        },
        {
          identifierType: 'IP' as const,
          candidates: { active: { version, digest: digests[1]! } },
        },
      ];

      try {
        const created = await Promise.all(
          identities.map((identity, index) =>
            prisma.authAttemptState.create({
              data: {
                identifierType: identity.identifierType,
                identifierVersion: version,
                identifierDigest: digests[index]!,
                progressionLevel: index + 2,
                lastFailureAt: quietFailureAt,
                penaltyUntil: new Date(now.getTime() + 60_000),
                delayFailureCount: 3,
                delayLastFailureAt: quietFailureAt,
              },
            }),
          ),
        );
        stateIds.push(...created.map((state) => state.id));

        const result = await attemptStateService.recordInvalidAttempt(
          identities,
          randomUUID(),
          now,
        );
        expect(result.penaltyActive).toBe(true);
        expect(result.delayMs).toBe(250);
        expect(result.penaltyUntil).toEqual(new Date(now.getTime() + 60_000));

        const states = await prisma.authAttemptState.findMany({
          where: { identifierVersion: version },
        });
        stateIds.push(...states.map((state) => state.id));
        expect(states).toHaveLength(2);
        expect(
          states.every(
            (state) =>
              state.progressionLevel >= 2 &&
              state.delayFailureCount === 1 &&
              state.delayLastFailureAt?.getTime() === now.getTime() &&
              state.penaltyUntil?.getTime() === now.getTime() + 60_000,
          ),
        ).toBe(true);

        const events = await prisma.authAttemptEvent.findMany({
          where: { stateId: { in: states.map((state) => state.id) } },
        });
        eventIds.push(...events.map((event) => event.id));
        expect(events).toHaveLength(2);
      } finally {
        const states = await prisma.authAttemptState.findMany({
          where: {
            identifierVersion: version,
            identifierDigest: { in: digests },
          },
          select: { id: true },
        });
        stateIds.push(...states.map((state) => state.id));
        const events = await prisma.authAttemptEvent.findMany({
          where: { stateId: { in: states.map((state) => state.id) } },
          select: { id: true },
        });
        eventIds.push(...events.map((event) => event.id));
      }
    });

    it('applies every approved progressive penalty duration and resets only after 24 hours', async () => {
      if (!prisma || !attemptStateService || !authIdentifiers) {
        throw new Error('Integration setup did not run.');
      }

      const accountKey = `progression-${randomUUID()}@example.test`;
      const ipAddress = '198.51.100.203';
      const identities = [
        {
          identifierType: 'ACCOUNT' as const,
          candidates: authIdentifiers.deriveForLookup(accountKey, 'ACCOUNT'),
        },
        {
          identifierType: 'IP' as const,
          candidates: authIdentifiers.deriveForLookup(ipAddress, 'IP'),
        },
      ];
      const thresholds = [
        { failures: 5, penaltyMs: 60_000 },
        { failures: 7, penaltyMs: 5 * 60_000 },
        { failures: 10, penaltyMs: 15 * 60_000 },
        { failures: 12, penaltyMs: 30 * 60_000 },
        { failures: 15, penaltyMs: 60 * 60_000 },
        { failures: 15, penaltyMs: 120 * 60_000 },
        { failures: 15, penaltyMs: 120 * 60_000 },
      ];
      let cursor = new Date(Date.now() - 2 * 60 * 60_000);
      try {
        for (const threshold of thresholds) {
          let finalResult:
            | Awaited<
                ReturnType<AuthAttemptStateService['recordInvalidAttempt']>
              >
            | undefined;
          for (let failure = 0; failure < threshold.failures; failure += 1) {
            cursor = new Date(cursor.getTime() + 1_000);
            finalResult = await attemptStateService.recordInvalidAttempt(
              identities,
              randomUUID(),
              cursor,
            );
          }
          expect(finalResult?.penaltyActive).toBe(true);
          expect(finalResult?.penaltyUntil?.getTime()).toBe(
            cursor.getTime() + threshold.penaltyMs,
          );
          expect(finalResult?.delayMs).toBe(0);
          cursor = new Date(finalResult!.penaltyUntil!.getTime() + 1);
        }

        cursor = new Date(cursor.getTime() + 24 * 60 * 60_000);
        const afterQuietPeriod = await attemptStateService.recordInvalidAttempt(
          identities,
          randomUUID(),
          cursor,
        );
        expect(afterQuietPeriod.penaltyActive).toBe(false);
        expect(afterQuietPeriod.penaltyUntil).toBeNull();

        const digests = identities.map(
          (identity) => identity.candidates.active.digest,
        );
        const states = await prisma.authAttemptState.findMany({
          where: { identifierDigest: { in: digests } },
        });
        stateIds.push(...states.map((state) => state.id));
        expect(states).toHaveLength(2);
        expect(states.every((state) => state.progressionLevel === 0)).toBe(
          true,
        );

        const events = await prisma.authAttemptEvent.findMany({
          where: { stateId: { in: states.map((state) => state.id) } },
        });
        eventIds.push(...events.map((event) => event.id));
        expect(
          events.filter((event) => event.outcome === 'INVALID_CREDENTIALS'),
        ).toHaveLength(
          (thresholds.reduce((total, item) => total + item.failures, 0) + 1) *
            identities.length,
        );

        const alerts = await prisma.securityAlert.findMany({
          where: { identifierDigest: { in: digests } },
        });
        alertIds.push(...alerts.map((alert) => alert.id));
        expect(new Set(alerts.map((alert) => alert.alertType))).toEqual(
          new Set([
            'FAILED_LOGIN_5_IN_5_MINUTES',
            'FAILED_LOGIN_10_IN_15_MINUTES',
          ]),
        );
      } finally {
        const digests = identities.map(
          (identity) => identity.candidates.active.digest,
        );
        const states = await prisma.authAttemptState.findMany({
          where: { identifierDigest: { in: digests } },
          select: { id: true },
        });
        stateIds.push(...states.map((state) => state.id));
        const events = await prisma.authAttemptEvent.findMany({
          where: { stateId: { in: states.map((state) => state.id) } },
          select: { id: true },
        });
        eventIds.push(...events.map((event) => event.id));
        const alerts = await prisma.securityAlert.findMany({
          where: { identifierDigest: { in: digests } },
          select: { id: true },
        });
        alertIds.push(...alerts.map((alert) => alert.id));
      }
    }, 60_000);

    it('applies the most restrictive active penalty and maximum account/IP delay', async () => {
      if (!prisma || !attemptStateService || !authIdentifiers) {
        throw new Error('Integration setup did not run.');
      }

      const accountKey = `dual-penalty-${randomUUID()}@example.test`;
      const ipAddress = '198.51.100.204';
      const account = authIdentifiers.deriveForLookup(accountKey, 'ACCOUNT');
      const ip = authIdentifiers.deriveForLookup(ipAddress, 'IP');
      const now = new Date(Date.now() + 5 * 60_000);
      const lastFailureAt = new Date(now.getTime() - 1_000);
      const [accountState, ipState] = await Promise.all([
        prisma.authAttemptState.create({
          data: {
            identifierType: 'ACCOUNT',
            identifierVersion: account.active.version,
            identifierDigest: account.active.digest,
            progressionLevel: 2,
            lastFailureAt,
            penaltyUntil: new Date(now.getTime() + 10_000),
            delayFailureCount: 1,
            delayLastFailureAt: lastFailureAt,
          },
        }),
        prisma.authAttemptState.create({
          data: {
            identifierType: 'IP',
            identifierVersion: ip.active.version,
            identifierDigest: ip.active.digest,
            progressionLevel: 3,
            lastFailureAt,
            penaltyUntil: new Date(now.getTime() + 30_000),
            delayFailureCount: 3,
            delayLastFailureAt: lastFailureAt,
          },
        }),
      ]);
      stateIds.push(accountState.id, ipState.id);

      const result = await attemptStateService.recordInvalidAttempt(
        [
          { identifierType: 'ACCOUNT', candidates: account },
          { identifierType: 'IP', candidates: ip },
        ],
        randomUUID(),
        now,
      );
      const events = await prisma.authAttemptEvent.findMany({
        where: { stateId: { in: [accountState.id, ipState.id] } },
        select: { id: true },
      });
      eventIds.push(...events.map((event) => event.id));
      expect(result.penaltyActive).toBe(true);
      expect(result.penaltyUntil?.getTime()).toBe(now.getTime() + 30_000);
      expect(result.delayMs).toBe(2_000);

      const refreshed = await prisma.authAttemptState.findMany({
        where: { id: { in: [accountState.id, ipState.id] } },
      });
      expect(
        refreshed.find((state) => state.identifierType === 'ACCOUNT')
          ?.delayFailureCount,
      ).toBe(2);
      expect(
        refreshed.find((state) => state.identifierType === 'IP')
          ?.delayFailureCount,
      ).toBe(4);
    });

    it('blocks and unblocks client accounts with atomic audit and session revocation', async () => {
      if (!prisma || !sessionService || !accountStatusService) {
        throw new Error('Integration setup did not run.');
      }

      const suffix = randomUUID();
      const adminEmail = `${testPrefix}-admin-${suffix}@example.test`;
      const targetEmail = `${testPrefix}-target-${suffix}@example.test`;
      const [admin, user] = await Promise.all([
        prisma.user.create({
          data: {
            fullName: 'Account Status Admin',
            email: adminEmail,
            emailNormalized: adminEmail,
            passwordHash: '$argon2id$synthetic-integration-hash',
            role: 'ADMIN',
          },
        }),
        prisma.user.create({
          data: {
            fullName: 'Account Status Integration',
            email: targetEmail,
            emailNormalized: targetEmail,
            passwordHash: '$argon2id$synthetic-integration-hash',
            role: 'CLIENT',
          },
        }),
      ]);
      const createdSessions: string[] = [];
      try {
        const first = await sessionService.create(user.id);
        createdSessions.push(first.sessionId);

        await expect(
          accountStatusService.block(
            admin.id,
            user.id,
            'Integration test block reason',
          ),
        ).resolves.toMatchObject({
          status: 'ADMIN_BLOCKED',
          revokedSessions: 1,
        });
        await expect(
          sessionService.validateAndTouch(first.cookieValue),
        ).resolves.toBeNull();
        await expect(sessionService.create(user.id)).rejects.toMatchObject({
          status: 401,
        });
        await expect(
          prisma.session.findUniqueOrThrow({
            where: { id: first.sessionId },
          }),
        ).resolves.toMatchObject({
          revocationReason: 'ADMIN_BLOCK',
        });

        await expect(
          accountStatusService.unblock(
            admin.id,
            user.id,
            'Integration test unblock reason',
          ),
        ).resolves.toMatchObject({
          status: 'ACTIVE',
          revokedSessions: 0,
        });
        await expect(
          sessionService.validateAndTouch(first.cookieValue),
        ).resolves.toBeNull();

        const audit = await prisma.accountAdminAudit.findMany({
          where: { targetUserId: user.id },
          orderBy: { createdAt: 'asc' },
        });
        expect(audit.map((entry) => entry.action)).toEqual([
          'ADMIN_BLOCK',
          'ADMIN_UNBLOCK',
        ]);
        expect(audit.every((entry) => entry.actorId === admin.id)).toBe(true);
        await expect(
          prisma.sessionAuditEvent.findFirst({
            where: {
              userId: user.id,
              action: 'SESSION_REVOKED',
              revocationReason: 'ADMIN_BLOCK',
            },
          }),
        ).resolves.toMatchObject({ affectedSessionCount: 1 });
        expect(audit.map((entry) => entry.reason)).toEqual([
          'Integration test block reason',
          'Integration test unblock reason',
        ]);

        await expect(
          accountStatusService.block(
            admin.id,
            admin.id,
            'Cannot target an administrative account',
          ),
        ).rejects.toMatchObject({ status: 403 });
      } finally {
        await prisma.sessionAuditEvent.deleteMany({
          where: { userId: { in: [admin.id, user.id] } },
        });
        await prisma.accountAdminAudit.deleteMany({
          where: {
            OR: [
              { actorId: { in: [admin.id, user.id] } },
              { targetUserId: { in: [admin.id, user.id] } },
            ],
          },
        });
        await prisma.session.deleteMany({
          where: { id: { in: createdSessions } },
        });
        await prisma.user.deleteMany({
          where: { id: { in: [admin.id, user.id] } },
        });
      }
    });

    it('allows SUPER_ADMIN to block providers but rejects non-admin actors and admin targets', async () => {
      if (!prisma || !accountStatusService) {
        throw new Error('Integration setup did not run.');
      }

      const suffix = randomUUID();
      const superAdminEmail = `super-admin-${suffix}@example.test`;
      const providerEmail = `provider-${suffix}@example.test`;
      const clientEmail = `client-${suffix}@example.test`;
      const adminTargetEmail = `admin-target-${suffix}@example.test`;
      const [superAdmin, provider, client, adminTarget] = await Promise.all([
        prisma.user.create({
          data: {
            fullName: 'Super Admin',
            email: superAdminEmail,
            emailNormalized: superAdminEmail,
            passwordHash: '$argon2id$synthetic-integration-hash',
            role: 'SUPER_ADMIN',
          },
        }),
        prisma.user.create({
          data: {
            fullName: 'Provider Target',
            email: providerEmail,
            emailNormalized: providerEmail,
            passwordHash: '$argon2id$synthetic-integration-hash',
            role: 'PROVIDER',
          },
        }),
        prisma.user.create({
          data: {
            fullName: 'Client Actor',
            email: clientEmail,
            emailNormalized: clientEmail,
            passwordHash: '$argon2id$synthetic-integration-hash',
            role: 'CLIENT',
          },
        }),
        prisma.user.create({
          data: {
            fullName: 'Admin Target',
            email: adminTargetEmail,
            emailNormalized: adminTargetEmail,
            passwordHash: '$argon2id$synthetic-integration-hash',
            role: 'ADMIN',
          },
        }),
      ]);

      try {
        await expect(
          accountStatusService.block(
            superAdmin.id,
            provider.id,
            'Provider policy violation',
          ),
        ).resolves.toMatchObject({ status: 'ADMIN_BLOCKED' });

        await expect(
          accountStatusService.block(
            client.id,
            provider.id,
            'Unauthorized actor',
          ),
        ).rejects.toMatchObject({ status: 403 });

        await expect(
          accountStatusService.block(
            superAdmin.id,
            adminTarget.id,
            'Administrative account changes are out of scope',
          ),
        ).rejects.toMatchObject({ status: 403 });

        const audit = await prisma.accountAdminAudit.findMany({
          where: {
            actorId: superAdmin.id,
            targetUserId: provider.id,
          },
        });
        expect(audit).toHaveLength(1);
        expect(audit[0]).toMatchObject({
          action: 'ADMIN_BLOCK',
          reason: 'Provider policy violation',
        });
      } finally {
        await prisma.sessionAuditEvent.deleteMany({
          where: {
            userId: {
              in: [superAdmin.id, provider.id, client.id, adminTarget.id],
            },
          },
        });
        await prisma.accountAdminAudit.deleteMany({
          where: {
            OR: [
              {
                actorId: {
                  in: [superAdmin.id, provider.id, client.id, adminTarget.id],
                },
              },
              {
                targetUserId: {
                  in: [superAdmin.id, provider.id, client.id, adminTarget.id],
                },
              },
            ],
          },
        });
        await prisma.session.deleteMany({
          where: {
            userId: {
              in: [superAdmin.id, provider.id, client.id, adminTarget.id],
            },
          },
        });
        await prisma.user.deleteMany({
          where: {
            id: {
              in: [superAdmin.id, provider.id, client.id, adminTarget.id],
            },
          },
        });
      }
    });

    it('persists a session with hashed cookie and CSRF tokens', async () => {
      if (!prisma || !userId) throw new Error('Integration setup did not run.');

      const now = new Date();
      const session = await prisma.session.create({
        data: {
          userId,
          tokenHash: 'a'.repeat(64),
          csrfTokenHash: 'b'.repeat(64),
          lastSeenAt: now,
          idleExpiresAt: new Date(now.getTime() + 30 * 60 * 1000),
          absoluteExpiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
        },
      });
      sessionIds.push(session.id);

      expect(session.tokenHash).toBe('a'.repeat(64));
      expect(session.csrfTokenHash).toBe('b'.repeat(64));
      expect(session.revokedAt).toBeNull();
      expect(session.revocationReason).toBeNull();

      await expect(
        prisma.session.create({
          data: {
            userId,
            tokenHash: '1'.repeat(64),
            csrfTokenHash: '2'.repeat(64),
            lastSeenAt: now,
            idleExpiresAt: new Date(now.getTime() + 30 * 60 * 1000),
            absoluteExpiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
            revokedAt: now,
          },
        }),
      ).rejects.toThrow();
    });

    it('creates, validates, touches, protects and revokes persisted sessions', async () => {
      if (!prisma || !userId || !sessionService) {
        throw new Error('Integration setup did not run.');
      }

      const now = new Date();
      const created = await sessionService.create(userId, now);
      sessionIds.push(created.sessionId);

      const creationAudit = await prisma.sessionAuditEvent.findFirst({
        where: { userId, action: 'SESSION_CREATED' },
        orderBy: { occurredAt: 'desc' },
      });
      expect(creationAudit).toMatchObject({
        affectedSessionCount: 1,
        revocationReason: null,
      });
      expect(creationAudit).not.toHaveProperty('sessionId');

      const stored = await prisma.session.findUniqueOrThrow({
        where: { id: created.sessionId },
      });
      expect(stored.tokenHash).not.toBe(created.cookieValue);
      expect(stored.csrfTokenHash).not.toBe(created.csrfToken);
      expect(stored.idleExpiresAt.getTime()).toBe(now.getTime() + 30 * 60_000);
      expect(stored.absoluteExpiresAt.getTime()).toBe(
        now.getTime() + 24 * 60 * 60_000,
      );
      await expect(
        sessionService.verifyCsrfToken(
          created.sessionId,
          created.csrfToken,
          now,
        ),
      ).resolves.toBe(true);
      await expect(
        sessionService.verifyCsrfToken(created.sessionId, 'wrong-token', now),
      ).resolves.toBe(false);

      const rotatedCsrfToken = await sessionService.rotateCsrfToken(
        created.sessionId,
        now,
      );
      expect(rotatedCsrfToken).not.toBe(created.csrfToken);
      await expect(
        sessionService.verifyCsrfToken(
          created.sessionId,
          created.csrfToken,
          now,
        ),
      ).resolves.toBe(false);
      await expect(
        sessionService.verifyCsrfToken(
          created.sessionId,
          rotatedCsrfToken,
          now,
        ),
      ).resolves.toBe(true);

      const touched = await sessionService.validateAndTouch(
        created.cookieValue,
        new Date(now.getTime() + 5 * 60_000),
      );
      expect(touched?.lastSeenAt).toEqual(new Date(now.getTime() + 5 * 60_000));
      expect(touched?.idleExpiresAt).toEqual(
        new Date(now.getTime() + 35 * 60_000),
      );
      expect(
        await prisma.sessionAuditEvent.count({
          where: { userId, action: 'SESSION_RENEWED' },
        }),
      ).toBeGreaterThanOrEqual(1);

      const other = await sessionService.create(
        userId,
        new Date(now.getTime() + 6 * 60_000),
      );
      sessionIds.push(other.sessionId);
      expect(other.sessionId).not.toBe(created.sessionId);
      expect(other.cookieValue).not.toBe(created.cookieValue);
      const closedCount = await sessionService.closeOtherSessions(
        userId,
        created.sessionId,
        new Date(now.getTime() + 7 * 60_000),
      );
      expect(closedCount).toBeGreaterThanOrEqual(1);
      await expect(
        prisma.sessionAuditEvent.findFirst({
          where: { userId, action: 'OTHER_SESSIONS_CLOSED' },
        }),
      ).resolves.toMatchObject({
        affectedSessionCount: closedCount,
        revocationReason: 'OTHER_SESSIONS_CLOSED',
      });

      await expect(
        sessionService.validateAndTouch(
          other.cookieValue,
          new Date(now.getTime() + 8 * 60_000),
        ),
      ).resolves.toBeNull();
      await expect(
        sessionService.validateAndTouch(
          created.cookieValue,
          new Date(now.getTime() + 8 * 60_000),
        ),
      ).resolves.not.toBeNull();

      await expect(
        sessionService.logout(
          created.sessionId,
          new Date(now.getTime() + 9 * 60_000),
        ),
      ).resolves.toBe(true);
      await expect(
        prisma.sessionAuditEvent.findFirst({
          where: { userId, action: 'SESSION_LOGGED_OUT' },
        }),
      ).resolves.toMatchObject({ revocationReason: 'LOGOUT' });
      await expect(
        sessionService.validateAndTouch(
          created.cookieValue,
          new Date(now.getTime() + 10 * 60_000),
        ),
      ).resolves.toBeNull();
    });

    it('revokes all sessions and records the aggregate audit event', async () => {
      if (!prisma || !sessionService || !userId) {
        throw new Error('Integration setup did not run.');
      }

      const first = await sessionService.create(userId);
      const second = await sessionService.create(userId);
      sessionIds.push(first.sessionId, second.sessionId);
      const now = new Date(Date.now() + 1_000);

      await expect(
        sessionService.revokeAll(userId, 'PASSWORD_CHANGED', now),
      ).resolves.toBeGreaterThanOrEqual(2);

      const revoked = await prisma.session.findMany({
        where: { id: { in: [first.sessionId, second.sessionId] } },
      });
      expect(
        revoked.every(
          (session) => session.revocationReason === 'PASSWORD_CHANGED',
        ),
      ).toBe(true);
      await expect(
        prisma.sessionAuditEvent.findFirst({
          where: {
            userId,
            action: 'SESSION_REVOKED',
            revocationReason: 'PASSWORD_CHANGED',
          },
          orderBy: { occurredAt: 'desc' },
        }),
      ).resolves.toMatchObject({ affectedSessionCount: 2 });
    });

    it('cleans expired records in bounded batches while preserving active security state', async () => {
      if (!prisma || !userId || !retentionService) {
        throw new Error('Integration setup did not run.');
      }

      const now = new Date();
      const old30Days = new Date(now.getTime() - 31 * 24 * 60 * 60_000);
      const old8Days = new Date(now.getTime() - 8 * 24 * 60 * 60_000);
      const old91Days = new Date(now.getTime() - 91 * 24 * 60 * 60_000);
      const old181Days = new Date(now.getTime() - 181 * 24 * 60 * 60_000);
      const recent = new Date(now.getTime() - 30 * 24 * 60 * 60_000);
      const recentStateTime = new Date(now.getTime() - 24 * 60 * 60_000);
      const stateDigest = randomBytes(32).toString('hex');
      const activePenaltyDigest = randomBytes(32).toString('hex');
      const recentStateDigest = randomBytes(32).toString('hex');
      const alertTriggerId = randomUUID();
      const expiredSessionHash = randomBytes(32).toString('hex');
      const revokedSessionHash = randomBytes(32).toString('hex');
      const activeSessionHash = randomBytes(32).toString('hex');
      const tokenHashes = [
        randomBytes(32).toString('hex'),
        randomBytes(32).toString('hex'),
        randomBytes(32).toString('hex'),
      ];

      const [expiredSession, revokedSession, activeSession] = await Promise.all(
        [
          prisma.session.create({
            data: {
              userId,
              createdAt: new Date(old30Days.getTime() - 48 * 60 * 60_000),
              tokenHash: expiredSessionHash,
              csrfTokenHash: randomBytes(32).toString('hex'),
              lastSeenAt: new Date(old30Days.getTime() - 60 * 60_000),
              idleExpiresAt: old30Days,
              absoluteExpiresAt: new Date(
                old30Days.getTime() + 24 * 60 * 60_000,
              ),
            },
          }),
          prisma.session.create({
            data: {
              userId,
              createdAt: new Date(old30Days.getTime() - 48 * 60 * 60_000),
              tokenHash: revokedSessionHash,
              csrfTokenHash: randomBytes(32).toString('hex'),
              lastSeenAt: old30Days,
              idleExpiresAt: new Date(old30Days.getTime() + 30 * 60_000),
              absoluteExpiresAt: new Date(
                old30Days.getTime() + 24 * 60 * 60_000,
              ),
              revokedAt: old30Days,
              revocationReason: 'LOGOUT',
            },
          }),
          prisma.session.create({
            data: {
              userId,
              tokenHash: activeSessionHash,
              csrfTokenHash: randomBytes(32).toString('hex'),
              lastSeenAt: now,
              idleExpiresAt: new Date(now.getTime() + 30 * 60_000),
              absoluteExpiresAt: new Date(now.getTime() + 24 * 60 * 60_000),
            },
          }),
        ],
      );
      sessionIds.push(expiredSession.id, revokedSession.id, activeSession.id);

      const [expiredToken, usedToken, activeToken] = await Promise.all([
        prisma.emailVerificationToken.create({
          data: {
            userId,
            tokenHash: tokenHashes[0]!,
            expiresAt: old8Days,
          },
        }),
        prisma.emailVerificationToken.create({
          data: {
            userId,
            tokenHash: tokenHashes[1]!,
            expiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60_000),
            usedAt: old8Days,
          },
        }),
        prisma.emailVerificationToken.create({
          data: {
            userId,
            tokenHash: tokenHashes[2]!,
            expiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60_000),
          },
        }),
      ]);

      const staleState = await prisma.authAttemptState.create({
        data: {
          identifierType: 'ACCOUNT',
          identifierVersion: 'retention-v1',
          identifierDigest: stateDigest,
          lastFailureAt: new Date(now.getTime() - 49 * 60 * 60_000),
        },
      });
      const activePenaltyState = await prisma.authAttemptState.create({
        data: {
          identifierType: 'IP',
          identifierVersion: 'retention-v1',
          identifierDigest: activePenaltyDigest,
          lastFailureAt: new Date(now.getTime() - 49 * 60 * 60_000),
          penaltyUntil: new Date(now.getTime() + 60 * 60_000),
        },
      });
      const recentState = await prisma.authAttemptState.create({
        data: {
          identifierType: 'ACCOUNT',
          identifierVersion: 'retention-v1',
          identifierDigest: recentStateDigest,
          lastFailureAt: recentStateTime,
        },
      });
      stateIds.push(staleState.id, activePenaltyState.id, recentState.id);

      const [oldEvent, recentEvent] = await Promise.all([
        prisma.authAttemptEvent.create({
          data: {
            attemptId: randomUUID(),
            stateId: staleState.id,
            outcome: 'INVALID_CREDENTIALS',
            occurredAt: old91Days,
          },
        }),
        prisma.authAttemptEvent.create({
          data: {
            attemptId: randomUUID(),
            stateId: recentState.id,
            outcome: 'SUCCESS',
            occurredAt: recent,
          },
        }),
      ]);
      eventIds.push(oldEvent.id, recentEvent.id);

      const [oldAlert, recentAlert] = await Promise.all([
        prisma.securityAlert.create({
          data: {
            identifierType: 'ACCOUNT',
            identifierVersion: 'retention-v1',
            identifierDigest: randomBytes(32).toString('hex'),
            alertType: 'FAILED_LOGIN_10_IN_15_MINUTES',
            priority: 'HIGH',
            triggerEventId: alertTriggerId,
            windowStartedAt: new Date(old181Days.getTime() - 15 * 60_000),
            windowEndedAt: old181Days,
            failedAttemptCount: 10,
            triggeredAt: old181Days,
          },
        }),
        prisma.securityAlert.create({
          data: {
            identifierType: 'IP',
            identifierVersion: 'retention-v1',
            identifierDigest: randomBytes(32).toString('hex'),
            alertType: 'FAILED_LOGIN_5_IN_5_MINUTES',
            priority: 'STANDARD',
            triggerEventId: randomUUID(),
            windowStartedAt: new Date(recent.getTime() - 5 * 60_000),
            windowEndedAt: recent,
            failedAttemptCount: 5,
            triggeredAt: recent,
          },
        }),
      ]);
      alertIds.push(oldAlert.id, recentAlert.id);

      const [oldSessionAudit, recentSessionAudit] = await Promise.all([
        prisma.sessionAuditEvent.create({
          data: {
            userId,
            action: 'SESSION_CREATED',
            occurredAt: old181Days,
          },
        }),
        prisma.sessionAuditEvent.create({
          data: { userId, action: 'SESSION_RENEWED', occurredAt: recent },
        }),
      ]);
      const [oldAdminAudit, recentAdminAudit] = await Promise.all([
        prisma.accountAdminAudit.create({
          data: {
            actorId: userId,
            targetUserId: userId,
            action: 'ADMIN_BLOCK',
            reason: 'Expired audit retention fixture',
            createdAt: old181Days,
          },
        }),
        prisma.accountAdminAudit.create({
          data: {
            actorId: userId,
            targetUserId: userId,
            action: 'ADMIN_UNBLOCK',
            reason: 'Recent audit retention fixture',
            createdAt: recent,
          },
        }),
      ]);

      try {
        const result = await retentionService.cleanupExpiredRecords(now, 1);
        expect(result).toEqual({
          sessions: 1,
          sessionAuditEvents: 1,
          accountAdminAudits: 1,
          emailVerificationTokens: 1,
          securityAlerts: 1,
          authAttemptEvents: 1,
          authAttemptStates: 1,
        });
        const secondBatch = await retentionService.cleanupExpiredRecords(
          now,
          1,
        );
        expect(secondBatch).toMatchObject({
          sessions: 1,
          emailVerificationTokens: 1,
          sessionAuditEvents: 0,
          accountAdminAudits: 0,
          securityAlerts: 0,
          authAttemptEvents: 0,
          authAttemptStates: 0,
        });

        await expect(
          prisma.session.findMany({
            where: {
              id: {
                in: [expiredSession.id, revokedSession.id, activeSession.id],
              },
            },
            select: { id: true },
          }),
        ).resolves.toEqual([{ id: activeSession.id }]);
        await expect(
          prisma.emailVerificationToken.findMany({
            where: {
              id: { in: [expiredToken.id, usedToken.id, activeToken.id] },
            },
            select: { id: true },
          }),
        ).resolves.toEqual([{ id: activeToken.id }]);
        await expect(
          prisma.authAttemptState.findMany({
            where: {
              id: {
                in: [staleState.id, activePenaltyState.id, recentState.id],
              },
            },
            select: { id: true },
          }),
        ).resolves.toHaveLength(2);
        await expect(
          prisma.authAttemptEvent.findMany({
            where: { id: { in: [oldEvent.id, recentEvent.id] } },
            select: { id: true },
          }),
        ).resolves.toEqual([{ id: recentEvent.id }]);
        await expect(
          prisma.securityAlert.findMany({
            where: { id: { in: [oldAlert.id, recentAlert.id] } },
            select: { id: true },
          }),
        ).resolves.toEqual([{ id: recentAlert.id }]);
        await expect(
          prisma.sessionAuditEvent.findMany({
            where: {
              id: { in: [oldSessionAudit.id, recentSessionAudit.id] },
            },
            select: { id: true },
          }),
        ).resolves.toEqual([{ id: recentSessionAudit.id }]);
        await expect(
          prisma.accountAdminAudit.findMany({
            where: { id: { in: [oldAdminAudit.id, recentAdminAudit.id] } },
            select: { id: true },
          }),
        ).resolves.toEqual([{ id: recentAdminAudit.id }]);
      } finally {
        await prisma.emailVerificationToken.deleteMany({
          where: {
            id: { in: [expiredToken.id, usedToken.id, activeToken.id] },
          },
        });
        await prisma.accountAdminAudit.deleteMany({
          where: { id: { in: [oldAdminAudit.id, recentAdminAudit.id] } },
        });
        await prisma.sessionAuditEvent.deleteMany({
          where: { id: { in: [oldSessionAudit.id, recentSessionAudit.id] } },
        });
        await prisma.session.deleteMany({
          where: {
            id: {
              in: [expiredSession.id, revokedSession.id, activeSession.id],
            },
          },
        });
      }
    }, 30_000);

    it('never extends idle expiry beyond the absolute session deadline', async () => {
      if (!sessionService || !userId) {
        throw new Error('Integration setup did not run.');
      }

      const now = new Date();
      const created = await sessionService.create(userId, now);
      sessionIds.push(created.sessionId);

      const nearAbsoluteExpiry = new Date(
        now.getTime() + 23 * 60 * 60_000 + 50 * 60_000,
      );
      await prisma!.session.update({
        where: { id: created.sessionId },
        data: {
          lastSeenAt: new Date(nearAbsoluteExpiry.getTime() - 25 * 60_000),
          idleExpiresAt: new Date(nearAbsoluteExpiry.getTime() + 5 * 60_000),
        },
      });
      const touched = await sessionService.validateAndTouch(
        created.cookieValue,
        nearAbsoluteExpiry,
      );
      expect(touched?.idleExpiresAt).toEqual(created.absoluteExpiresAt);

      await expect(
        sessionService.validateAndTouch(
          created.cookieValue,
          created.absoluteExpiresAt,
        ),
      ).resolves.toBeNull();

      const expired = await prisma!.session.findUniqueOrThrow({
        where: { id: created.sessionId },
      });
      expect(expired.revocationReason).toBe('SESSION_EXPIRED');
      await expect(
        prisma!.sessionAuditEvent.findFirst({
          where: { userId, action: 'SESSION_EXPIRED' },
        }),
      ).resolves.toMatchObject({
        revocationReason: 'SESSION_EXPIRED',
        affectedSessionCount: 1,
      });
    });

    it('rejects a session whose idle expiry exceeds absolute expiry', async () => {
      if (!prisma || !userId) {
        throw new Error('Integration setup did not run.');
      }

      const now = new Date();
      await expect(
        prisma.session.create({
          data: {
            userId,
            tokenHash: 'c'.repeat(64),
            csrfTokenHash: 'd'.repeat(64),
            lastSeenAt: now,
            idleExpiresAt: new Date(now.getTime() + 25 * 60 * 60 * 1000),
            absoluteExpiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
          },
        }),
      ).rejects.toThrow();
    });

    it('enforces unique HMAC state and retains event references after state cleanup', async () => {
      if (!prisma) throw new Error('Integration setup did not run.');

      const state = await prisma.authAttemptState.create({
        data: {
          identifierType: 'ACCOUNT',
          identifierVersion: 'v1',
          identifierDigest: 'e'.repeat(64),
        },
      });
      stateIds.push(state.id);

      await expect(
        prisma.authAttemptState.create({
          data: {
            identifierType: 'ACCOUNT',
            identifierVersion: 'v1',
            identifierDigest: 'e'.repeat(64),
          },
        }),
      ).rejects.toMatchObject({ code: 'P2002' });

      const attemptId = randomUUID();
      const event = await prisma.authAttemptEvent.create({
        data: {
          attemptId,
          stateId: state.id,
          outcome: 'INVALID_CREDENTIALS',
        },
      });
      eventIds.push(event.id);

      await expect(
        prisma.authAttemptEvent.create({
          data: {
            attemptId,
            stateId: state.id,
            outcome: 'INVALID_CREDENTIALS',
          },
        }),
      ).rejects.toMatchObject({ code: 'P2002' });

      await prisma.authAttemptState.delete({ where: { id: state.id } });
      const retainedEvent = await prisma.authAttemptEvent.findUniqueOrThrow({
        where: { id: event.id },
      });

      expect(retainedEvent.stateId).toBe(state.id);
    });

    it('applies the first progressive penalty atomically and delays only later invalid attempts', async () => {
      if (!prisma || !attemptStateService) {
        throw new Error('Integration setup did not run.');
      }

      const identities = [
        {
          identifierType: 'ACCOUNT' as const,
          candidates: {
            active: { version: 'v-test', digest: '1'.repeat(64) },
          },
        },
        {
          identifierType: 'IP' as const,
          candidates: {
            active: { version: 'v-test', digest: '2'.repeat(64) },
          },
        },
      ];
      const start = new Date();
      let fifthAttemptResult:
        | Awaited<ReturnType<AuthAttemptStateService['recordInvalidAttempt']>>
        | undefined;

      for (let index = 0; index < 5; index += 1) {
        const result = await attemptStateService.recordInvalidAttempt(
          identities,
          randomUUID(),
          new Date(start.getTime() + index * 1_000),
        );
        if (index === 4) fifthAttemptResult = result;
      }

      expect(fifthAttemptResult?.penaltyActive).toBe(true);
      expect(fifthAttemptResult?.penaltyUntil?.getTime()).toBe(
        start.getTime() + 4_000 + 60_000,
      );
      expect(fifthAttemptResult?.delayMs).toBe(0);

      const sixthAttempt = await attemptStateService.recordInvalidAttempt(
        identities,
        randomUUID(),
        new Date(start.getTime() + 5_000),
      );
      expect(sixthAttempt.penaltyActive).toBe(true);
      expect(sixthAttempt.penaltyUntil).toEqual(
        fifthAttemptResult?.penaltyUntil,
      );
      expect(sixthAttempt.delayMs).toBe(250);

      const persistedStates = await prisma.authAttemptState.findMany({
        where: {
          identifierVersion: 'v-test',
          identifierDigest: { in: ['1'.repeat(64), '2'.repeat(64)] },
        },
      });
      stateIds.push(...persistedStates.map((state) => state.id));
      const persistedAlerts = await prisma.securityAlert.findMany({
        where: {
          identifierVersion: 'v-test',
          identifierDigest: { in: ['1'.repeat(64), '2'.repeat(64)] },
        },
      });
      alertIds.push(...persistedAlerts.map((alert) => alert.id));
      const persistedEvents = await prisma.authAttemptEvent.findMany({
        where: { stateId: { in: persistedStates.map((state) => state.id) } },
      });
      eventIds.push(...persistedEvents.map((event) => event.id));

      expect(persistedStates).toHaveLength(2);
      expect(persistedAlerts).toHaveLength(2);
      expect(persistedEvents).toHaveLength(12);
    });

    it('serializes concurrent failures against the same account and IP state', async () => {
      if (!prisma || !attemptStateService) {
        throw new Error('Integration setup did not run.');
      }

      const identities = [
        {
          identifierType: 'ACCOUNT' as const,
          candidates: {
            active: { version: 'v-concurrent', digest: '3'.repeat(64) },
          },
        },
        {
          identifierType: 'IP' as const,
          candidates: {
            active: { version: 'v-concurrent', digest: '4'.repeat(64) },
          },
        },
      ];
      const now = new Date();
      const results = await Promise.all(
        Array.from({ length: 5 }, () =>
          attemptStateService.recordInvalidAttempt(
            identities,
            randomUUID(),
            now,
          ),
        ),
      );

      expect(results.filter((result) => result.penaltyActive)).toHaveLength(1);

      const states = await prisma.authAttemptState.findMany({
        where: {
          identifierVersion: 'v-concurrent',
          identifierDigest: { in: ['3'.repeat(64), '4'.repeat(64)] },
        },
      });
      stateIds.push(...states.map((state) => state.id));
      const events = await prisma.authAttemptEvent.findMany({
        where: { stateId: { in: states.map((state) => state.id) } },
      });
      eventIds.push(...events.map((event) => event.id));
      const alerts = await prisma.securityAlert.findMany({
        where: {
          identifierVersion: 'v-concurrent',
          identifierDigest: { in: ['3'.repeat(64), '4'.repeat(64)] },
        },
      });
      alertIds.push(...alerts.map((alert) => alert.id));

      expect(states).toHaveLength(2);
      expect(events).toHaveLength(10);
      expect(alerts).toHaveLength(2);
    });

    it('serializes account and IP failures across independent PostgreSQL pools', async () => {
      if (!prisma || !attemptStateService) {
        throw new Error('Integration setup did not run.');
      }

      const secondPrisma = new PrismaService();
      await secondPrisma.$connect();
      const secondService = new AuthAttemptStateService(
        new AuthAttemptTransactionService(secondPrisma),
      );
      const version = `cross-pool-${randomUUID().slice(0, 8)}`;
      const accountDigest = randomBytes(32).toString('hex');
      const ipDigest = randomBytes(32).toString('hex');
      const identities = [
        {
          identifierType: 'ACCOUNT' as const,
          candidates: { active: { version, digest: accountDigest } },
        },
        {
          identifierType: 'IP' as const,
          candidates: { active: { version, digest: ipDigest } },
        },
      ];
      const now = new Date();

      try {
        const results = await Promise.all(
          Array.from({ length: 5 }, (_, index) => {
            const service =
              index % 2 === 0 ? attemptStateService : secondService;
            return service.recordInvalidAttempt(identities, randomUUID(), now);
          }),
        );
        expect(results.filter((result) => result.penaltyActive)).toHaveLength(
          1,
        );

        const digests = [accountDigest, ipDigest];
        const states = await prisma.authAttemptState.findMany({
          where: {
            identifierVersion: version,
            identifierDigest: { in: digests },
          },
        });
        stateIds.push(...states.map((state) => state.id));
        const events = await prisma.authAttemptEvent.findMany({
          where: { stateId: { in: states.map((state) => state.id) } },
        });
        eventIds.push(...events.map((event) => event.id));
        const alerts = await prisma.securityAlert.findMany({
          where: {
            identifierVersion: version,
            identifierDigest: { in: digests },
          },
        });
        alertIds.push(...alerts.map((alert) => alert.id));

        expect(states).toHaveLength(2);
        expect(
          states.every(
            (state) =>
              state.progressionLevel === 1 &&
              state.penaltyUntil?.getTime() === now.getTime() + 60_000,
          ),
        ).toBe(true);
        expect(events).toHaveLength(10);
        expect(alerts).toHaveLength(2);
      } finally {
        const states = await prisma.authAttemptState.findMany({
          where: {
            identifierVersion: version,
            identifierDigest: { in: [accountDigest, ipDigest] },
          },
          select: { id: true },
        });
        stateIds.push(...states.map((state) => state.id));
        const events = await prisma.authAttemptEvent.findMany({
          where: { stateId: { in: states.map((state) => state.id) } },
          select: { id: true },
        });
        eventIds.push(...events.map((event) => event.id));
        const alerts = await prisma.securityAlert.findMany({
          where: {
            identifierVersion: version,
            identifierDigest: { in: [accountDigest, ipDigest] },
          },
          select: { id: true },
        });
        alertIds.push(...alerts.map((alert) => alert.id));
        await secondPrisma.$disconnect();
      }
    }, 30_000);

    it('reconciles previous and active HMAC states without losing events or alerts', async () => {
      if (!prisma || !attemptStateService) {
        throw new Error('Integration setup did not run.');
      }

      const now = new Date();
      const accountActive = await prisma.authAttemptState.create({
        data: {
          identifierType: 'ACCOUNT',
          identifierVersion: 'v-active',
          identifierDigest: '5'.repeat(64),
          progressionLevel: 1,
          lastFailureAt: new Date(now.getTime() - 10 * 60_000),
          penaltyUntil: new Date(now.getTime() + 5 * 60_000),
          delayFailureCount: 2,
          delayLastFailureAt: new Date(now.getTime() - 20 * 60_000),
        },
      });
      const accountPrevious = await prisma.authAttemptState.create({
        data: {
          identifierType: 'ACCOUNT',
          identifierVersion: 'v-previous',
          identifierDigest: '6'.repeat(64),
          progressionLevel: 2,
          lastFailureAt: new Date(now.getTime() - 5 * 60_000),
          penaltyUntil: new Date(now.getTime() + 60_000),
        },
      });
      const ipPrevious = await prisma.authAttemptState.create({
        data: {
          identifierType: 'IP',
          identifierVersion: 'v-previous',
          identifierDigest: '7'.repeat(64),
        },
      });
      stateIds.push(accountActive.id, accountPrevious.id, ipPrevious.id);

      const duplicateAttemptId = randomUUID();
      const activeEvent = await prisma.authAttemptEvent.create({
        data: {
          attemptId: duplicateAttemptId,
          stateId: accountActive.id,
          outcome: 'INVALID_CREDENTIALS',
          occurredAt: new Date(now.getTime() - 10 * 60_000),
        },
      });
      const duplicatePreviousEvent = await prisma.authAttemptEvent.create({
        data: {
          attemptId: duplicateAttemptId,
          stateId: accountPrevious.id,
          outcome: 'INVALID_CREDENTIALS',
          occurredAt: new Date(now.getTime() - 10 * 60_000),
        },
      });
      const uniquePreviousEvent = await prisma.authAttemptEvent.create({
        data: {
          attemptId: randomUUID(),
          stateId: accountPrevious.id,
          outcome: 'INVALID_CREDENTIALS',
          occurredAt: new Date(now.getTime() - 5 * 60_000),
        },
      });
      const ipPreviousEvent = await prisma.authAttemptEvent.create({
        data: {
          attemptId: randomUUID(),
          stateId: ipPrevious.id,
          outcome: 'INVALID_CREDENTIALS',
          occurredAt: new Date(now.getTime() - 5 * 60_000),
        },
      });
      eventIds.push(
        activeEvent.id,
        duplicatePreviousEvent.id,
        uniquePreviousEvent.id,
        ipPreviousEvent.id,
      );

      const accountAlert = await prisma.securityAlert.create({
        data: {
          identifierType: 'ACCOUNT',
          identifierVersion: 'v-previous',
          identifierDigest: '6'.repeat(64),
          alertType: 'FAILED_LOGIN_5_IN_5_MINUTES',
          priority: 'STANDARD',
          triggerEventId: uniquePreviousEvent.id,
          windowStartedAt: new Date(now.getTime() - 5 * 60_000),
          windowEndedAt: now,
          failedAttemptCount: 5,
          triggeredAt: now,
        },
      });
      const ipAlert = await prisma.securityAlert.create({
        data: {
          identifierType: 'IP',
          identifierVersion: 'v-previous',
          identifierDigest: '7'.repeat(64),
          alertType: 'FAILED_LOGIN_10_IN_15_MINUTES',
          priority: 'HIGH',
          triggerEventId: ipPreviousEvent.id,
          windowStartedAt: new Date(now.getTime() - 15 * 60_000),
          windowEndedAt: now,
          failedAttemptCount: 10,
          triggeredAt: now,
        },
      });
      alertIds.push(accountAlert.id, ipAlert.id);

      const identities = [
        {
          identifierType: 'ACCOUNT' as const,
          candidates: {
            active: { version: 'v-active', digest: '5'.repeat(64) },
            previous: { version: 'v-previous', digest: '6'.repeat(64) },
          },
        },
        {
          identifierType: 'IP' as const,
          candidates: {
            active: { version: 'v-active', digest: '8'.repeat(64) },
            previous: { version: 'v-previous', digest: '7'.repeat(64) },
          },
        },
      ];
      const secondPrisma = new PrismaService();
      await secondPrisma.$connect();

      try {
        const secondService = new AuthAttemptStateService(
          new AuthAttemptTransactionService(secondPrisma),
        );
        const results = await Promise.all([
          attemptStateService.recordInvalidAttempt(
            identities,
            randomUUID(),
            now,
          ),
          secondService.recordInvalidAttempt(identities, randomUUID(), now),
        ]);

        expect(results.every((result) => result.penaltyActive)).toBe(true);
        expect(results.map((result) => result.delayMs).sort()).toEqual([
          250, 500,
        ]);

        const remainingStates = await prisma.authAttemptState.findMany({
          where: {
            identifierDigest: {
              in: [
                '5'.repeat(64),
                '6'.repeat(64),
                '7'.repeat(64),
                '8'.repeat(64),
              ],
            },
          },
        });
        stateIds.push(...remainingStates.map((state) => state.id));
        expect(remainingStates).toHaveLength(2);
        expect(
          remainingStates.every(
            (state) => state.identifierVersion === 'v-active',
          ),
        ).toBe(true);
        const migratedAccount = remainingStates.find(
          (state) => state.identifierType === 'ACCOUNT',
        );
        expect(migratedAccount?.progressionLevel).toBe(2);
        expect(migratedAccount?.delayFailureCount).toBe(2);

        const migratedEvents = await prisma.authAttemptEvent.findMany({
          where: { stateId: { in: remainingStates.map((state) => state.id) } },
        });
        eventIds.push(...migratedEvents.map((event) => event.id));
        expect(migratedEvents).toHaveLength(7);

        const migratedAlerts = await prisma.securityAlert.findMany({
          where: {
            triggerEventId: {
              in: [uniquePreviousEvent.id, ipPreviousEvent.id],
            },
          },
        });
        alertIds.push(...migratedAlerts.map((alert) => alert.id));
        expect(migratedAlerts).toHaveLength(2);
        expect(
          migratedAlerts.every(
            (alert) => alert.identifierVersion === 'v-active',
          ),
        ).toBe(true);
      } finally {
        await secondPrisma.$disconnect();
        const migratedStates = await prisma.authAttemptState.findMany({
          where: {
            identifierDigest: {
              in: [
                '5'.repeat(64),
                '6'.repeat(64),
                '7'.repeat(64),
                '8'.repeat(64),
              ],
            },
          },
          select: { id: true },
        });
        stateIds.push(...migratedStates.map((state) => state.id));
        const migratedEvents = await prisma.authAttemptEvent.findMany({
          where: {
            stateId: {
              in: [
                accountActive.id,
                accountPrevious.id,
                ipPrevious.id,
                ...migratedStates.map((state) => state.id),
              ],
            },
          },
          select: { id: true },
        });
        eventIds.push(...migratedEvents.map((event) => event.id));
        const remainingAlerts = await prisma.securityAlert.findMany({
          where: {
            identifierDigest: {
              in: [
                '5'.repeat(64),
                '6'.repeat(64),
                '7'.repeat(64),
                '8'.repeat(64),
              ],
            },
          },
          select: { id: true },
        });
        alertIds.push(...remainingAlerts.map((alert) => alert.id));
      }
    });

    it('rolls back every HMAC migration write when a later event insert fails', async () => {
      if (!prisma || !attemptStateService) {
        throw new Error('Integration setup did not run.');
      }

      const now = new Date();
      const accountActive = await prisma.authAttemptState.create({
        data: {
          identifierType: 'ACCOUNT',
          identifierVersion: 'v-active',
          identifierDigest: '9'.repeat(64),
          progressionLevel: 1,
          lastFailureAt: new Date(now.getTime() - 10 * 60_000),
          penaltyUntil: new Date(now.getTime() + 60_000),
        },
      });
      const accountPrevious = await prisma.authAttemptState.create({
        data: {
          identifierType: 'ACCOUNT',
          identifierVersion: 'v-previous',
          identifierDigest: 'a'.repeat(64),
          progressionLevel: 2,
          lastFailureAt: new Date(now.getTime() - 5 * 60_000),
          penaltyUntil: new Date(now.getTime() + 5 * 60_000),
        },
      });
      const ipPrevious = await prisma.authAttemptState.create({
        data: {
          identifierType: 'IP',
          identifierVersion: 'v-previous',
          identifierDigest: 'b'.repeat(64),
        },
      });
      stateIds.push(accountActive.id, accountPrevious.id, ipPrevious.id);

      const duplicateAttemptId = randomUUID();
      const activeEvent = await prisma.authAttemptEvent.create({
        data: {
          attemptId: duplicateAttemptId,
          stateId: accountActive.id,
          outcome: 'INVALID_CREDENTIALS',
          occurredAt: new Date(now.getTime() - 10 * 60_000),
        },
      });
      const previousEvent = await prisma.authAttemptEvent.create({
        data: {
          attemptId: duplicateAttemptId,
          stateId: accountPrevious.id,
          outcome: 'INVALID_CREDENTIALS',
          occurredAt: new Date(now.getTime() - 5 * 60_000),
        },
      });
      const ipPreviousEvent = await prisma.authAttemptEvent.create({
        data: {
          attemptId: randomUUID(),
          stateId: ipPrevious.id,
          outcome: 'INVALID_CREDENTIALS',
          occurredAt: new Date(now.getTime() - 5 * 60_000),
        },
      });
      eventIds.push(activeEvent.id, previousEvent.id, ipPreviousEvent.id);

      const accountAlert = await prisma.securityAlert.create({
        data: {
          identifierType: 'ACCOUNT',
          identifierVersion: 'v-previous',
          identifierDigest: 'a'.repeat(64),
          alertType: 'FAILED_LOGIN_5_IN_5_MINUTES',
          priority: 'STANDARD',
          triggerEventId: previousEvent.id,
          windowStartedAt: new Date(now.getTime() - 5 * 60_000),
          windowEndedAt: now,
          failedAttemptCount: 5,
          triggeredAt: now,
        },
      });
      const ipAlert = await prisma.securityAlert.create({
        data: {
          identifierType: 'IP',
          identifierVersion: 'v-previous',
          identifierDigest: 'b'.repeat(64),
          alertType: 'FAILED_LOGIN_10_IN_15_MINUTES',
          priority: 'HIGH',
          triggerEventId: ipPreviousEvent.id,
          windowStartedAt: new Date(now.getTime() - 15 * 60_000),
          windowEndedAt: now,
          failedAttemptCount: 10,
          triggeredAt: now,
        },
      });
      alertIds.push(accountAlert.id, ipAlert.id);

      const identities = [
        {
          identifierType: 'ACCOUNT' as const,
          candidates: {
            active: { version: 'v-active', digest: '9'.repeat(64) },
            previous: { version: 'v-previous', digest: 'a'.repeat(64) },
          },
        },
        {
          identifierType: 'IP' as const,
          candidates: {
            active: { version: 'v-active', digest: 'c'.repeat(64) },
            previous: { version: 'v-previous', digest: 'b'.repeat(64) },
          },
        },
      ];

      await expect(
        attemptStateService.recordInvalidAttempt(
          identities,
          duplicateAttemptId,
          now,
        ),
      ).rejects.toMatchObject({ code: 'P2002' });

      const remainingStates = await prisma.authAttemptState.findMany({
        where: {
          id: { in: [accountActive.id, accountPrevious.id, ipPrevious.id] },
        },
      });
      expect(remainingStates).toHaveLength(3);
      expect(
        remainingStates.find((state) => state.id === accountActive.id),
      ).toMatchObject({
        identifierVersion: 'v-active',
        identifierDigest: '9'.repeat(64),
        progressionLevel: 1,
      });
      expect(
        remainingStates.find((state) => state.id === accountPrevious.id),
      ).toMatchObject({
        identifierVersion: 'v-previous',
        identifierDigest: 'a'.repeat(64),
        progressionLevel: 2,
      });
      expect(
        remainingStates.find((state) => state.id === ipPrevious.id),
      ).toMatchObject({
        identifierVersion: 'v-previous',
        identifierDigest: 'b'.repeat(64),
      });
      await expect(
        prisma.authAttemptState.findUnique({
          where: {
            identifierType_identifierVersion_identifierDigest: {
              identifierType: 'IP',
              identifierVersion: 'v-active',
              identifierDigest: 'c'.repeat(64),
            },
          },
        }),
      ).resolves.toBeNull();

      const remainingEvents = await prisma.authAttemptEvent.findMany({
        where: {
          stateId: {
            in: [accountActive.id, accountPrevious.id, ipPrevious.id],
          },
        },
      });
      expect(remainingEvents).toHaveLength(3);
      expect(remainingEvents.map((event) => event.id).sort()).toEqual(
        [activeEvent.id, previousEvent.id, ipPreviousEvent.id].sort(),
      );

      const remainingAlerts = await prisma.securityAlert.findMany({
        where: { id: { in: [accountAlert.id, ipAlert.id] } },
      });
      expect(remainingAlerts).toHaveLength(2);
      expect(
        remainingAlerts.every(
          (alert) => alert.identifierVersion === 'v-previous',
        ),
      ).toBe(true);
    });

    it('makes alert creation idempotent for a triggering event and alert type', async () => {
      if (!prisma) throw new Error('Integration setup did not run.');

      const now = new Date();
      const triggerEventId = randomUUID();
      const alert = await prisma.securityAlert.create({
        data: {
          identifierType: 'IP',
          identifierVersion: 'v1',
          identifierDigest: 'f'.repeat(64),
          alertType: 'FAILED_LOGIN_5_IN_5_MINUTES',
          priority: 'STANDARD',
          triggerEventId,
          windowStartedAt: new Date(now.getTime() - 5 * 60 * 1000),
          windowEndedAt: now,
          failedAttemptCount: 5,
          triggeredAt: now,
        },
      });
      alertIds.push(alert.id);

      await expect(
        prisma.securityAlert.create({
          data: {
            identifierType: 'IP',
            identifierVersion: 'v1',
            identifierDigest: 'f'.repeat(64),
            alertType: 'FAILED_LOGIN_5_IN_5_MINUTES',
            priority: 'STANDARD',
            triggerEventId,
            windowStartedAt: new Date(now.getTime() - 5 * 60 * 1000),
            windowEndedAt: now,
            failedAttemptCount: 5,
            triggeredAt: now,
          },
        }),
      ).rejects.toMatchObject({ code: 'P2002' });

      await expect(
        prisma.securityAlert.create({
          data: {
            identifierType: 'IP',
            identifierVersion: 'v1',
            identifierDigest: '0'.repeat(64),
            alertType: 'FAILED_LOGIN_5_IN_5_MINUTES',
            priority: 'HIGH',
            triggerEventId: randomUUID(),
            windowStartedAt: new Date(now.getTime() - 5 * 60 * 1000),
            windowEndedAt: now,
            failedAttemptCount: 5,
            triggeredAt: now,
          },
        }),
      ).rejects.toThrow();
    });
  },
);
