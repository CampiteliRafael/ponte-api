import { randomUUID } from 'node:crypto';
import { config as loadEnv } from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import 'reflect-metadata';

const envPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../../../.env',
);
loadEnv({ path: envPath });

const developmentDatabaseUrl = process.env.DATABASE_URL;
const testDatabaseUrl = process.env.DATABASE_URL_TEST;
const prefix = `feat005-${randomUUID()}`;

describe.skipIf(!testDatabaseUrl)('payment persistence integration', () => {
  let prisma: PrismaService | undefined;
  let originalDatabaseUrl: string | undefined;
  let clientId: string | undefined;
  let providerId: string | undefined;
  let requestId: string | undefined;
  let proposalId: string | undefined;
  let contractId: string | undefined;

  beforeAll(async () => {
    originalDatabaseUrl = process.env.DATABASE_URL;
    if (!testDatabaseUrl || !developmentDatabaseUrl) {
      throw new Error(
        'DATABASE_URL and DATABASE_URL_TEST are required for payment integration tests.',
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

    const client = await prisma.user.create({
      data: {
        fullName: 'FEAT-005 Payment Client',
        email: `${prefix}-client@example.test`,
        emailNormalized: `${prefix}-client@example.test`,
        passwordHash: '$argon2id$synthetic-integration-hash',
        role: 'CLIENT',
      },
    });
    clientId = client.id;
    const provider = await prisma.user.create({
      data: {
        fullName: 'FEAT-005 Payment Provider',
        email: `${prefix}-provider@example.test`,
        emailNormalized: `${prefix}-provider@example.test`,
        passwordHash: '$argon2id$synthetic-integration-hash',
        role: 'PROVIDER',
      },
    });
    providerId = provider.id;

    const now = new Date();
    const request = await prisma.serviceRequest.create({
      data: {
        clientId,
        title: 'FEAT-005 integration request',
        description: 'Synthetic request for payment persistence tests.',
        category: 'TECHNOLOGY',
        mode: 'IN_PERSON',
        city: 'Campo Grande',
        state: 'MS',
        desiredExecutionAt: new Date(now.getTime() + 5 * 86_400_000),
        expiresAt: new Date(now.getTime() + 7 * 86_400_000),
      },
    });
    requestId = request.id;

    const proposal = await prisma.proposal.create({
      data: {
        serviceRequestId: request.id,
        providerId,
        amountCents: 12_550,
        description: 'Synthetic proposal for payment persistence tests.',
        estimatedCompletionAt: new Date(now.getTime() + 4 * 86_400_000),
      },
    });
    proposalId = proposal.id;

    const contract = await prisma.contract.create({
      data: {
        serviceRequestId: request.id,
        proposalId: proposal.id,
        clientId,
        providerId,
        totalAmountCents: 12_550,
        status: 'AWAITING_INITIAL_PAYMENT',
        acceptedAt: now,
        initialPaymentDueAt: new Date(now.getTime() + 86_400_000),
      },
    });
    contractId = contract.id;
  }, 20_000);

  afterAll(async () => {
    if (prisma) {
      if (contractId) {
        const payments = await prisma.payment.findMany({
          where: { contractId },
          select: { id: true },
        });
        await prisma.paymentAttempt.deleteMany({
          where: { paymentId: { in: payments.map((payment) => payment.id) } },
        });
        await prisma.payment.deleteMany({ where: { contractId } });
        await prisma.contract.deleteMany({ where: { id: contractId } });
      }
      if (proposalId) {
        await prisma.proposalVersion.deleteMany({ where: { proposalId } });
        await prisma.proposal.deleteMany({ where: { id: proposalId } });
      }
      if (requestId) {
        await prisma.serviceRequestAttachment.deleteMany({
          where: { serviceRequestId: requestId },
        });
        await prisma.serviceRequest.deleteMany({ where: { id: requestId } });
      }
      const userIds = [clientId, providerId].filter((value): value is string =>
        Boolean(value),
      );
      if (userIds.length > 0) {
        await prisma.user.deleteMany({ where: { id: { in: userIds } } });
      }
      await prisma.$disconnect();
    }
    if (originalDatabaseUrl) process.env.DATABASE_URL = originalDatabaseUrl;
    else delete process.env.DATABASE_URL;
  });

  it('persists two exact payment stages and prevents concurrent attempts per stage', async () => {
    if (!prisma || !contractId) {
      throw new Error('Payment integration setup did not run.');
    }
    const dueAt = new Date(Date.now() + 86_400_000);
    const initial = await prisma.payment.create({
      data: {
        contractId,
        stage: 'INITIAL',
        amountCents: 6_275,
        status: 'PENDING',
        dueAt,
      },
    });
    const final = await prisma.payment.create({
      data: {
        contractId,
        stage: 'FINAL',
        amountCents: 6_275,
        status: 'PENDING',
        dueAt: new Date(dueAt.getTime() + 86_400_000),
      },
    });
    expect(initial.amountCents + final.amountCents).toBe(12_550);

    const firstAttempt = await prisma.paymentAttempt.create({
      data: {
        paymentId: initial.id,
        attemptNumber: 1,
        method: 'PIX',
        status: 'PENDING',
        gatewayReference: `${prefix}-initial-1`,
      },
    });
    await expect(
      prisma.paymentAttempt.create({
        data: {
          paymentId: initial.id,
          attemptNumber: 2,
          method: 'CARD',
          status: 'PENDING',
          gatewayReference: `${prefix}-initial-2`,
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });

    await prisma.paymentAttempt.update({
      where: { id: firstAttempt.id },
      data: { status: 'FAILED', gatewayStatus: 'declined' },
    });
    const retry = await prisma.paymentAttempt.create({
      data: {
        paymentId: initial.id,
        attemptNumber: 2,
        method: 'CARD',
        status: 'PENDING',
        gatewayReference: `${prefix}-initial-retry`,
      },
    });
    expect(retry.attemptNumber).toBe(2);

    await expect(
      prisma.payment.create({
        data: {
          contractId,
          stage: 'INITIAL',
          amountCents: 6_275,
          status: 'PENDING',
          dueAt,
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });

    const persisted = await prisma.payment.findMany({
      where: { contractId },
      include: { attempts: { orderBy: { attemptNumber: 'asc' } } },
      orderBy: { stage: 'asc' },
    });
    expect(persisted).toHaveLength(2);
    expect(persisted[0]?.attempts).toHaveLength(2);
    expect(persisted[1]?.attempts).toHaveLength(0);
  });
});
