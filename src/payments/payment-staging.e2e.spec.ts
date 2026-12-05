import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { config as loadEnv } from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module.js';
import { JwtTokenService } from '../auth/jwt-token.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const envPath = resolve(dirname(fileURLToPath(import.meta.url)), '../../.env');
loadEnv({ path: envPath });

const enabled = process.env.RUN_JUNTOS_SE_FAZ_STAGING_E2E === 'true';
const databaseUrl = process.env.DATABASE_URL;
const testDatabaseUrl = process.env.DATABASE_URL_TEST;
const gatewayToken = process.env.JUNTOS_SE_FAZ_API_TOKEN;
const prefix = `payment-staging-e2e-${randomUUID()}`;

function assertSafeTestConfiguration(): asserts testDatabaseUrl is string {
  if (!databaseUrl || !testDatabaseUrl) {
    throw new Error('DATABASE_URL and DATABASE_URL_TEST are required.');
  }
  if (!gatewayToken?.trim()) {
    throw new Error(
      'JUNTOS_SE_FAZ_API_TOKEN is required for live Staging tests.',
    );
  }

  const development = new URL(databaseUrl);
  const test = new URL(testDatabaseUrl);
  const loopback = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
  const testName = decodeURIComponent(test.pathname.slice(1));

  if (!loopback.has(test.hostname) || !testName.endsWith('_test')) {
    throw new Error(
      'Live Staging E2E tests require DATABASE_URL_TEST on loopback and a database name ending in _test.',
    );
  }

  const sameHost =
    development.hostname === test.hostname ||
    (loopback.has(development.hostname) && loopback.has(test.hostname));
  const sameDatabase =
    sameHost &&
    (development.port || '5432') === (test.port || '5432') &&
    development.pathname === test.pathname;
  if (sameDatabase) {
    throw new Error('DATABASE_URL_TEST must be different from DATABASE_URL.');
  }
}

describe.skipIf(!enabled)(
  'payments HTTP E2E — Juntos Se Faz Staging real',
  () => {
    let app: INestApplication | undefined;
    let prisma: PrismaService | undefined;
    let baseUrl = '';
    let accessToken = '';
    let clientId = '';
    let providerId = '';
    let requestId = '';
    let proposalId = '';
    let contractId = '';

    function database(): PrismaService {
      if (!prisma) throw new Error('E2E database was not initialized.');
      return prisma;
    }

    async function api(
      path: string,
      init: RequestInit = {},
    ): Promise<{ status: number; body: Record<string, unknown> }> {
      const response = await fetch(`${baseUrl}/api/v1${path}`, {
        ...init,
        headers: {
          ...(init.body ? { 'Content-Type': 'application/json' } : {}),
          ...(init.headers ?? {}),
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
      });
      const body: unknown = await response.json().catch(() => null);
      return {
        status: response.status,
        body:
          body && typeof body === 'object' && !Array.isArray(body)
            ? (body as Record<string, unknown>)
            : {},
      };
    }

    beforeAll(async () => {
      assertSafeTestConfiguration();

      // The application and all its Prisma operations must point to the isolated test database.
      process.env.DATABASE_URL = testDatabaseUrl;
      app = await NestFactory.create(AppModule, { logger: false });
      app.setGlobalPrefix('api/v1');
      await app.listen(0, '127.0.0.1');
      baseUrl = await app.getUrl();
      prisma = app.get(PrismaService);

      const client = await prisma.user.create({
        data: {
          fullName: 'Live Staging E2E Client',
          email: `${prefix}-client@example.test`,
          emailNormalized: `${prefix}-client@example.test`,
          passwordHash: '$argon2id$synthetic-staging-e2e-hash',
          role: 'CLIENT',
        },
      });
      clientId = client.id;

      const provider = await prisma.user.create({
        data: {
          fullName: 'Live Staging E2E Provider',
          email: `${prefix}-provider@example.test`,
          emailNormalized: `${prefix}-provider@example.test`,
          passwordHash: '$argon2id$synthetic-staging-e2e-hash',
          role: 'PROVIDER',
        },
      });
      providerId = provider.id;

      const now = new Date();
      const request = await prisma.serviceRequest.create({
        data: {
          clientId,
          title: 'Live payment gateway staging test',
          description:
            'Synthetic fixture created only in the isolated E2E database.',
          category: 'TECHNOLOGY',
          mode: 'IN_PERSON',
          city: 'Campo Grande',
          state: 'MS',
          desiredExecutionAt: new Date(now.getTime() + 5 * 86_400_000),
          status: 'CONTRACTED',
          expiresAt: new Date(now.getTime() + 7 * 86_400_000),
        },
      });
      requestId = request.id;

      const proposal = await prisma.proposal.create({
        data: {
          serviceRequestId: request.id,
          providerId,
          amountCents: 12_550,
          description: 'Synthetic accepted proposal for live gateway E2E.',
          estimatedCompletionAt: new Date(now.getTime() + 4 * 86_400_000),
          status: 'ACCEPTED',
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

      await prisma.payment.create({
        data: {
          contractId,
          stage: 'INITIAL',
          amountCents: 6_275,
          status: 'PENDING',
          dueAt: new Date(now.getTime() + 86_400_000),
        },
      });

      accessToken = app
        .get(JwtTokenService)
        .issue({ id: clientId, role: 'CLIENT' }).accessToken;
    }, 30_000);

    afterAll(async () => {
      if (prisma) {
        if (contractId) {
          const payments = await prisma.payment.findMany({
            where: { contractId },
            select: { id: true },
          });
          await prisma.paymentAttempt.deleteMany({
            where: { paymentId: { in: payments.map(({ id }) => id) } },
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
        const userIds = [clientId, providerId].filter(Boolean);
        if (userIds.length) {
          await prisma.notification.deleteMany({
            where: { userId: { in: userIds } },
          });
          await prisma.user.deleteMany({ where: { id: { in: userIds } } });
        }
      }
      if (app) await app.close();
      if (databaseUrl) process.env.DATABASE_URL = databaseUrl;
      else delete process.env.DATABASE_URL;
    }, 30_000);

    it('rejects unauthenticated requests without contacting the gateway', async () => {
      const response = await fetch(`${baseUrl}/api/v1/payments`);
      expect(response.status).toBe(401);
    });

    it('creates an attempt through HTTP using the real Staging gateway', async () => {
      const result = await api('/payments', {
        method: 'POST',
        body: JSON.stringify({
          contractId,
          stage: 'INITIAL',
          method: 'PIX',
        }),
      });

      expect(result.status).toBe(201);
      expect(result.body).toMatchObject({
        id: expect.any(String),
        attemptNumber: 1,
        method: 'PIX',
        status: 'PENDING',
        environment: 'staging',
        simulated: true,
      });

      const attemptId = result.body.id;
      expect(typeof attemptId).toBe('string');
      const stored = await database().paymentAttempt.findUniqueOrThrow({
        where: { id: attemptId as string },
      });
      expect(stored).toMatchObject({
        paymentId: expect.any(String),
        status: 'PENDING',
        environment: 'staging',
        simulated: true,
      });
      expect(stored.gatewayPaymentId).toEqual(expect.any(String));
      expect(stored.gatewayReference).toMatch(/^jf-/);
    }, 45_000);

    it('lists and retrieves the payment created by the real gateway flow', async () => {
      const list = await api('/payments?stage=INITIAL&limit=10');
      expect(list.status).toBe(200);
      expect(list.body.data).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            contractId,
            stage: 'INITIAL',
            amountCents: 6_275,
            attempts: expect.arrayContaining([
              expect.objectContaining({ attemptNumber: 1, method: 'PIX' }),
            ]),
          }),
        ]),
      );

      const payment = await database().payment.findUniqueOrThrow({
        where: { contractId_stage: { contractId, stage: 'INITIAL' } },
      });
      const detail = await api(`/payments/${payment.id}`);
      expect(detail.status).toBe(200);
      expect(detail.body).toMatchObject({
        id: payment.id,
        contractId,
        stage: 'INITIAL',
        amountCents: 6_275,
      });
    });

    it('declines the first attempt in Staging and retries through the attempts endpoint', async () => {
      const payment = await database().payment.findUniqueOrThrow({
        where: { contractId_stage: { contractId, stage: 'INITIAL' } },
      });
      const firstAttempt = await database().paymentAttempt.findFirstOrThrow({
        where: { paymentId: payment.id, attemptNumber: 1 },
      });

      const declined = await api(
        `/payments/${payment.id}/attempts/${firstAttempt.id}/simulate-decline`,
        { method: 'POST' },
      );
      expect(declined.status).toBe(200);
      expect(declined.body.status).toBe('FAILED');

      const retry = await api(
        `/contracts/${contractId}/payments/INITIAL/attempts`,
        {
          method: 'POST',
          body: JSON.stringify({ method: 'PIX' }),
        },
      );
      expect(retry.status).toBe(201);
      expect(retry.body).toMatchObject({
        attemptNumber: 2,
        method: 'PIX',
        status: 'PENDING',
        environment: 'staging',
        simulated: true,
      });

      const persisted = await database().paymentAttempt.findUniqueOrThrow({
        where: { id: retry.body.id as string },
      });
      expect(persisted.gatewayPaymentId).toEqual(expect.any(String));
      expect(persisted.gatewayStatus).toBe('pending');
    }, 90_000);

    it('approves the retry in Staging and verifies payment and contract persistence', async () => {
      const payment = await prisma.payment.findUniqueOrThrow({
        where: { contractId_stage: { contractId, stage: 'INITIAL' } },
      });
      const retry = await prisma.paymentAttempt.findFirstOrThrow({
        where: { paymentId: payment.id, attemptNumber: 2 },
      });

      const approved = await api(
        `/payments/${payment.id}/attempts/${retry.id}/simulate-approval`,
        { method: 'POST' },
      );
      expect(approved.status).toBe(200);
      expect(approved.body).toMatchObject({
        id: retry.id,
        status: 'PAID',
        environment: 'staging',
        simulated: true,
      });

      await expect(
        database().payment.findUniqueOrThrow({ where: { id: payment.id } }),
      ).resolves.toMatchObject({ status: 'PAID' });
      await expect(
        database().contract.findUniqueOrThrow({ where: { id: contractId } }),
      ).resolves.toMatchObject({ status: 'IN_PROGRESS' });
    }, 45_000);

    it('rejects malformed payment payloads before any gateway operation', async () => {
      const result = await api('/payments', {
        method: 'POST',
        body: JSON.stringify({
          contractId,
          stage: 'INVALID',
          method: 'PIX',
          amountCents: 1,
        }),
      });
      expect(result.status).toBe(400);
    });
  },
);
