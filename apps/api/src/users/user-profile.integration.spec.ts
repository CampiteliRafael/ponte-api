import { randomUUID } from 'node:crypto';
import { config as loadEnv } from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Argon2AdmissionService } from '../auth/argon2-admission.service.js';
import { PasswordHasherService } from '../auth/password-hasher.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { UserProfileService } from './user-profile.service.js';
import 'reflect-metadata';

const envPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../../../.env',
);
loadEnv({ path: envPath });

const developmentDatabaseUrl = process.env.DATABASE_URL;
const testDatabaseUrl = process.env.DATABASE_URL_TEST;
const emailPrefix = `task010-${randomUUID()}-`;

describe.skipIf(!testDatabaseUrl)('UserProfileService integration', () => {
  let prisma: PrismaService | undefined;
  let service: UserProfileService | undefined;
  let admission: Argon2AdmissionService | undefined;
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
    service = new UserProfileService(
      prisma,
      new PasswordHasherService(admission),
    );
  }, 20_000);

  afterAll(async () => {
    if (prisma) {
      if (createdUserIds.length > 0) {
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

  it('creates a client and stores only an Argon2id hash', async () => {
    if (!service || !prisma) throw new Error('Integration setup did not run.');

    const email = `${emailPrefix}client@Example.test`;
    const result = await service.createClient({
      fullName: 'Client Integration',
      email: ` ${email} `,
      password: 'synthetic-client-password',
      phone: '+55 11 90000-0000',
    });
    createdUserIds.push(result.user.id);

    expect(result.user.role).toBe('CLIENT');
    expect(result.user.email).toBe(email);
    expect(result.user.emailVerifiedAt).toBeNull();
    expect(result.clientProfile.phone).toBe('+55 11 90000-0000');

    const storedUser = await prisma.user.findUniqueOrThrow({
      where: { id: result.user.id },
    });
    expect(storedUser.emailNormalized).toBe(email.toLowerCase());
    expect(storedUser.passwordHash).toMatch(/^\$argon2id\$/);
    expect(storedUser.passwordHash).not.toContain('synthetic-client-password');
  });

  it('creates a provider with the approved profile fields', async () => {
    if (!service || !prisma) throw new Error('Integration setup did not run.');

    const email = `${emailPrefix}provider@example.test`;
    const result = await service.createProvider({
      fullName: 'Provider Integration',
      email,
      password: 'synthetic-provider-password',
      professionalName: 'Provider Services',
      servicesDescription: 'Technical and home services',
      phone: null,
      city: 'Campo Grande',
      state: 'MS',
      serviceCategories: ['TECHNOLOGY', 'HOME_REPAIRS'],
      serviceModes: ['IN_PERSON', 'REMOTE'],
    });
    createdUserIds.push(result.user.id);

    expect(result.user.role).toBe('PROVIDER');
    expect(result.user.emailVerifiedAt).toBeNull();
    expect(result.providerProfile.professionalName).toBe('Provider Services');
    expect(result.providerProfile.serviceCategories).toEqual([
      'TECHNOLOGY',
      'HOME_REPAIRS',
    ]);
    expect(result.providerProfile.serviceModes).toEqual([
      'IN_PERSON',
      'REMOTE',
    ]);

    const storedUser = await prisma.user.findUniqueOrThrow({
      where: { id: result.user.id },
    });
    expect(storedUser.passwordHash).toMatch(/^\$argon2id\$/);
  });

  it('enforces email uniqueness after normalization', async () => {
    if (!service || !prisma) throw new Error('Integration setup did not run.');

    const email = `${emailPrefix}unique@example.test`;
    const first = await service.createClient({
      fullName: 'First User',
      email,
      password: 'synthetic-first-password',
    });
    createdUserIds.push(first.user.id);

    await expect(
      service.createClient({
        fullName: 'Duplicate User',
        email: email.toUpperCase(),
        password: 'synthetic-second-password',
      }),
    ).rejects.toMatchObject({ code: 'P2002' });

    await expect(
      prisma.user.count({ where: { emailNormalized: email.toLowerCase() } }),
    ).resolves.toBe(1);
  });

  it('rolls back user creation when provider profile persistence fails', async () => {
    if (!service || !prisma) {
      throw new Error('Integration setup did not run.');
    }

    const email = `${emailPrefix}rollback@example.test`;
    await expect(
      service.createProvider({
        fullName: 'Rollback Provider',
        email,
        password: 'synthetic-rollback-password',
        professionalName: 'Rollback Services',
        servicesDescription: 'Description',
        serviceCategories: ['INVALID' as never],
      }),
    ).rejects.toThrow();

    await expect(
      prisma.user.count({ where: { emailNormalized: email.toLowerCase() } }),
    ).resolves.toBe(0);
  });

  it('rejects invalid profile data before creating a user', async () => {
    if (!service || !prisma) throw new Error('Integration setup did not run.');

    const email = `${emailPrefix}invalid@example.test`;
    await expect(
      service.createProvider({
        fullName: 'Invalid Provider',
        email,
        password: 'synthetic-invalid-password',
        professionalName: ' ',
        servicesDescription: 'Description',
      }),
    ).rejects.toThrow('Professional name is required.');

    await expect(
      prisma.user.count({ where: { emailNormalized: email.toLowerCase() } }),
    ).resolves.toBe(0);
  });
});
