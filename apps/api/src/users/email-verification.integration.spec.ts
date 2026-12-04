import { randomUUID } from 'node:crypto';
import { config as loadEnv } from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Argon2AdmissionService } from '../auth/argon2-admission.service.js';
import { PasswordHasherService } from '../auth/password-hasher.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { UserProfileService } from './user-profile.service.js';
import {
  EmailAlreadyVerifiedError,
  EmailVerificationService,
  hashEmailVerificationToken,
  InvalidEmailVerificationTokenError,
  UserNotFoundForVerificationError,
} from './email-verification.service.js';
import 'reflect-metadata';

const envPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../../../.env',
);
loadEnv({ path: envPath });

const developmentDatabaseUrl = process.env.DATABASE_URL;
const testDatabaseUrl = process.env.DATABASE_URL_TEST;
const emailPrefix = `email-verification-${randomUUID()}-`;

describe.skipIf(!testDatabaseUrl)(
  'EmailVerificationService integration',
  () => {
    let prisma: PrismaService | undefined;
    let verification: EmailVerificationService | undefined;
    let admission: Argon2AdmissionService | undefined;
    let profiles: UserProfileService | undefined;
    let originalDatabaseUrl: string | undefined;
    const createdUserIds: string[] = [];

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
      admission = new Argon2AdmissionService();
      const passwordHasher = new PasswordHasherService(admission);
      profiles = new UserProfileService(prisma, passwordHasher);
      verification = new EmailVerificationService(prisma);
    }, 20_000);

    afterAll(async () => {
      if (prisma) {
        if (createdUserIds.length > 0) {
          await prisma.emailVerificationToken.deleteMany({
            where: { userId: { in: createdUserIds } },
          });
          await prisma.providerProfile.deleteMany({
            where: { userId: { in: createdUserIds } },
          });
          await prisma.clientProfile.deleteMany({
            where: { userId: { in: createdUserIds } },
          });
          await prisma.user.deleteMany({
            where: { id: { in: createdUserIds } },
          });
        }

        await admission?.onModuleDestroy();
        await prisma.$disconnect();
      }

      if (originalDatabaseUrl) {
        process.env.DATABASE_URL = originalDatabaseUrl;
      } else {
        delete process.env.DATABASE_URL;
      }
    });

    async function createUnverifiedUser(suffix: string): Promise<string> {
      if (!profiles) throw new Error('Integration setup did not run.');

      const user = await profiles.createClient({
        fullName: 'Email Verification User',
        email: `${emailPrefix}${suffix}@example.test`,
        password: `synthetic-${suffix}-password`,
      });
      createdUserIds.push(user.user.id);
      return user.user.id;
    }

    it('stores only a token hash and applies the approved 24-hour lifetime', async () => {
      if (!verification || !prisma) {
        throw new Error('Integration setup did not run.');
      }

      const userId = await createUnverifiedUser('issue');
      const issued = await verification.issueToken(userId);
      const stored = await prisma.emailVerificationToken.findUniqueOrThrow({
        where: { tokenHash: hashEmailVerificationToken(issued.token) },
      });

      expect(issued.token).toHaveLength(43);
      expect(stored.tokenHash).not.toBe(issued.token);
      expect(
        stored.expiresAt.getTime() - stored.createdAt.getTime(),
      ).toBeGreaterThan(23 * 60 * 60 * 1000);
      expect(
        stored.expiresAt.getTime() - stored.createdAt.getTime(),
      ).toBeLessThanOrEqual(24 * 60 * 60 * 1000);
      expect(stored.usedAt).toBeNull();
      expect(stored.invalidatedAt).toBeNull();
    });

    it('invalidates the previous token when issuing a replacement', async () => {
      if (!verification || !prisma) {
        throw new Error('Integration setup did not run.');
      }

      const userId = await createUnverifiedUser('replace');
      const first = await verification.issueToken(userId);
      const second = await verification.issueToken(userId);
      const stored = await prisma.emailVerificationToken.findMany({
        where: { userId },
        orderBy: { createdAt: 'asc' },
      });

      expect(stored).toHaveLength(2);
      expect(stored[0].invalidatedAt).not.toBeNull();
      expect(stored[1].invalidatedAt).toBeNull();
      await expect(
        verification.verifyToken(first.token),
      ).rejects.toBeInstanceOf(InvalidEmailVerificationTokenError);
      await expect(
        verification.verifyToken(second.token),
      ).resolves.toMatchObject({ userId });
    });

    it('verifies the user and consumes the token exactly once', async () => {
      if (!verification || !prisma) {
        throw new Error('Integration setup did not run.');
      }

      const userId = await createUnverifiedUser('single-use');
      const issued = await verification.issueToken(userId);
      const result = await verification.verifyToken(issued.token);
      const user = await prisma.user.findUniqueOrThrow({
        where: { id: userId },
      });
      const stored = await prisma.emailVerificationToken.findUniqueOrThrow({
        where: { tokenHash: hashEmailVerificationToken(issued.token) },
      });

      expect(result.userId).toBe(userId);
      expect(user.emailVerifiedAt).not.toBeNull();
      expect(stored.usedAt).not.toBeNull();
      await expect(
        verification.verifyToken(issued.token),
      ).rejects.toBeInstanceOf(InvalidEmailVerificationTokenError);
    });

    it('rejects expired tokens', async () => {
      if (!verification || !prisma) {
        throw new Error('Integration setup did not run.');
      }

      const userId = await createUnverifiedUser('expired');
      const issued = await verification.issueToken(userId);
      await prisma.emailVerificationToken.update({
        where: { tokenHash: hashEmailVerificationToken(issued.token) },
        data: { expiresAt: new Date(Date.now() - 1_000) },
      });

      await expect(
        verification.verifyToken(issued.token),
      ).rejects.toBeInstanceOf(InvalidEmailVerificationTokenError);
    });

    it('allows only one concurrent verification to consume a token', async () => {
      if (!verification || !prisma) {
        throw new Error('Integration setup did not run.');
      }

      const userId = await createUnverifiedUser('concurrent');
      const issued = await verification.issueToken(userId);
      const results = await Promise.allSettled([
        verification.verifyToken(issued.token),
        verification.verifyToken(issued.token),
      ]);

      expect(
        results.filter((result) => result.status === 'fulfilled'),
      ).toHaveLength(1);
      expect(
        results.filter((result) => result.status === 'rejected'),
      ).toHaveLength(1);
      await expect(
        prisma.user.findUniqueOrThrow({ where: { id: userId } }),
      ).resolves.toMatchObject({ emailVerifiedAt: expect.any(Date) });
    });

    it('does not issue another token for an already verified account', async () => {
      if (!verification) throw new Error('Integration setup did not run.');

      const userId = await createUnverifiedUser('already-verified');
      const issued = await verification.issueToken(userId);
      await verification.verifyToken(issued.token);

      await expect(verification.issueToken(userId)).rejects.toBeInstanceOf(
        EmailAlreadyVerifiedError,
      );
    });

    it('rejects unknown users and malformed tokens without exposing token state', async () => {
      if (!verification) throw new Error('Integration setup did not run.');

      await expect(
        verification.issueToken(randomUUID()),
      ).rejects.toBeInstanceOf(UserNotFoundForVerificationError);
      await expect(
        verification.verifyToken('not-a-token'),
      ).rejects.toBeInstanceOf(InvalidEmailVerificationTokenError);
    });
  },
);
