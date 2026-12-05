import 'dotenv/config';
import argon2 from 'argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, type Prisma } from '../src/generated/prisma/client.ts';
import { PASSWORD_HASH_OPTIONS } from '../src/auth/password-hash-options.ts';
import { normalizeEmailAddress } from '../src/users/email-address.ts';

type DemoRole = 'CLIENT' | 'PROVIDER';

interface DemoAccount {
  email: string;
  password: string;
  role: DemoRole;
}

function requiredEnvironmentVariable(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function readDemoAccount(
  emailVariable: string,
  passwordVariable: string,
  role: DemoRole,
): DemoAccount & { emailNormalized: string } {
  const email = requiredEnvironmentVariable(emailVariable);
  const password = requiredEnvironmentVariable(passwordVariable);

  if (password.length < 12 || password.length > 1_024) {
    throw new Error(
      `${passwordVariable} must contain between 12 and 1024 characters.`,
    );
  }

  const normalized = normalizeEmailAddress(email);
  return {
    email: normalized.email,
    emailNormalized: normalized.emailNormalized,
    password,
    role,
  };
}

function assertSafeDevelopmentDatabase(connectionString: string): void {
  if (process.env.NODE_ENV !== 'development') {
    throw new Error(
      'The development seed can only run when NODE_ENV=development.',
    );
  }

  let databaseUrl: URL;
  try {
    databaseUrl = new URL(connectionString);
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL.');
  }

  const host = databaseUrl.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  const databaseName = decodeURIComponent(
    databaseUrl.pathname.replace(/^\/+/, ''),
  );

  if (!['localhost', '127.0.0.1', '::1'].includes(host)) {
    throw new Error(
      'The development seed only accepts a local PostgreSQL host.',
    );
  }

  if (!['ponte_api', 'ponte_api_test'].includes(databaseName)) {
    throw new Error(
      'The development seed only accepts the isolated ponte_api or ponte_api_test database.',
    );
  }
}

async function upsertDemoAccount(
  transaction: Prisma.TransactionClient,
  account: DemoAccount & { emailNormalized: string },
  passwordHash: string,
): Promise<void> {
  const existing = await transaction.user.findUnique({
    where: { emailNormalized: account.emailNormalized },
    select: { id: true, role: true },
  });

  if (existing && existing.role !== account.role) {
    throw new Error(
      `The configured ${account.role} seed email is already assigned to a ${existing.role} account.`,
    );
  }

  const user = existing
    ? await transaction.user.update({
        where: { id: existing.id },
        data: {
          fullName:
            account.role === 'CLIENT'
              ? 'Cliente de demonstração'
              : 'Prestador de demonstração',
          email: account.email,
          passwordHash,
          status: 'ACTIVE',
          passwordChangeRequired: false,
        },
        select: { id: true },
      })
    : await transaction.user.create({
        data: {
          fullName:
            account.role === 'CLIENT'
              ? 'Cliente de demonstração'
              : 'Prestador de demonstração',
          email: account.email,
          emailNormalized: account.emailNormalized,
          passwordHash,
          role: account.role,
          status: 'ACTIVE',
          passwordChangeRequired: false,
        },
        select: { id: true },
      });

  if (account.role === 'CLIENT') {
    await transaction.clientProfile.upsert({
      where: { userId: user.id },
      create: { userId: user.id },
      update: {},
    });
    return;
  }

  await transaction.providerProfile.upsert({
    where: { userId: user.id },
    create: {
      userId: user.id,
      professionalName: 'Prestador de demonstração',
      servicesDescription: 'Perfil fictício destinado a testes locais da API.',
      serviceCategories: ['TECHNOLOGY'],
      serviceModes: ['REMOTE'],
      isActive: true,
    },
    update: {
      professionalName: 'Prestador de demonstração',
      servicesDescription: 'Perfil fictício destinado a testes locais da API.',
      serviceCategories: ['TECHNOLOGY'],
      serviceModes: ['REMOTE'],
      isActive: true,
    },
  });
}

async function main(): Promise<void> {
  const connectionString = requiredEnvironmentVariable('DATABASE_URL');
  assertSafeDevelopmentDatabase(connectionString);

  const clientAccount = readDemoAccount(
    'SEED_CLIENT_EMAIL',
    'SEED_CLIENT_PASSWORD',
    'CLIENT',
  );
  const providerAccount = readDemoAccount(
    'SEED_PROVIDER_EMAIL',
    'SEED_PROVIDER_PASSWORD',
    'PROVIDER',
  );

  if (clientAccount.emailNormalized === providerAccount.emailNormalized) {
    throw new Error(
      'Client and provider seed accounts must use different email addresses.',
    );
  }

  const [clientPasswordHash, providerPasswordHash] = await Promise.all([
    argon2.hash(clientAccount.password, PASSWORD_HASH_OPTIONS),
    argon2.hash(providerAccount.password, PASSWORD_HASH_OPTIONS),
  ]);

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });

  try {
    await prisma.$transaction(async (transaction) => {
      await upsertDemoAccount(transaction, clientAccount, clientPasswordHash);
      await upsertDemoAccount(
        transaction,
        providerAccount,
        providerPasswordHash,
      );
    });

    console.info('Development seed completed.');
    console.info(`CLIENT: ${clientAccount.email}`);
    console.info(`PROVIDER: ${providerAccount.email}`);
    console.info(
      'Both demo accounts are ACTIVE and have their matching profiles.',
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(
    'Development seed failed:',
    error instanceof Error ? error.message : error,
  );
  process.exitCode = 1;
});
