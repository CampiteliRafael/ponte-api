import { config as loadEnv } from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Argon2AdmissionService } from '../auth/argon2-admission.service.js';
import { PasswordHasherService } from '../auth/password-hasher.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { normalizeEmailAddress } from './email-address.js';

const envPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../../.env',
);
loadEnv({ path: envPath });

async function bootstrapSuperAdmin(): Promise<void> {
  const name = process.env.SUPER_ADMIN_BOOTSTRAP_NAME?.trim() ?? '';
  const rawEmail = process.env.SUPER_ADMIN_BOOTSTRAP_EMAIL ?? '';
  const password = process.env.SUPER_ADMIN_BOOTSTRAP_PASSWORD ?? '';
  if (
    name.length < 2 ||
    name.length > 200 ||
    password.length < 16 ||
    password.length > 1_024
  ) {
    throw new TypeError(
      'Set a 2-200 character name, email and a 16-1024 character bootstrap password.',
    );
  }
  const email = normalizeEmailAddress(rawEmail);
  const prisma = new PrismaService();
  const admission = new Argon2AdmissionService();
  const passwordHasher = new PasswordHasherService(admission);

  try {
    await prisma.$connect();
    const existing = await prisma.user.findFirst({
      where: { role: 'SUPER_ADMIN' },
      select: { id: true },
    });
    if (existing) {
      throw new Error(
        'A SUPER_ADMIN account already exists; bootstrap stopped.',
      );
    }

    const passwordHash = await passwordHasher.hash(password);
    await prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw<Array<{ locked: number }>>`
        WITH advisory_lock AS MATERIALIZED (
          SELECT pg_advisory_xact_lock(20261203, 1)
        )
        SELECT 1 AS locked FROM advisory_lock
      `;
      const current = await transaction.user.findFirst({
        where: { role: 'SUPER_ADMIN' },
        select: { id: true },
      });
      if (current) {
        throw new Error(
          'A SUPER_ADMIN account already exists; bootstrap stopped.',
        );
      }
      await transaction.user.create({
        data: {
          fullName: name,
          email: email.email,
          emailNormalized: email.emailNormalized,
          passwordHash,
          role: 'SUPER_ADMIN',
          status: 'ACTIVE',
          passwordChangeRequired: true,
        },
        select: { id: true },
      });
    });
    console.info(
      'Initial SUPER_ADMIN provisioned. The first login requires a password change.',
    );
  } finally {
    await prisma.$disconnect();
    await admission.onModuleDestroy();
  }
}

void bootstrapSuperAdmin().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : 'SUPER_ADMIN bootstrap failed.',
  );
  process.exitCode = 1;
});
