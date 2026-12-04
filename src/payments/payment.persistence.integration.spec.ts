import { randomUUID } from 'node:crypto';
import { config as loadEnv } from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import { NotificationService } from '../notifications/notification.service.js';
import { PaymentService } from './payment.service.js';
import {
  PaymentGatewayService,
  type GatewayPaymentResponse,
} from './payment-gateway.service.js';
import 'reflect-metadata';

const envPath = resolve(dirname(fileURLToPath(import.meta.url)), '../../.env');
loadEnv({ path: envPath });

const developmentDatabaseUrl = process.env.DATABASE_URL;
const testDatabaseUrl = process.env.DATABASE_URL_TEST;
const prefix = `payment-persistence-${randomUUID()}`;
const fixedNow = new Date();

function gatewayResponse(
  id: string,
  status: GatewayPaymentResponse['status'],
): GatewayPaymentResponse {
  return {
    id,
    status,
    environment: 'staging',
    simulated: true,
    createdAt: fixedNow.toISOString(),
  };
}

const gateway = {
  createPayment: vi.fn<PaymentGatewayService['createPayment']>(),
  performAction: vi.fn<PaymentGatewayService['performAction']>(),
};

function assertSafeTestDatabase(
  developmentUrl: string | undefined,
  testUrl: string | undefined,
): asserts testUrl is string {
  if (!developmentUrl || !testUrl) {
    throw new Error(
      'DATABASE_URL and DATABASE_URL_TEST are required for payment integration tests.',
    );
  }

  const developmentDatabase = new URL(developmentUrl);
  const testDatabase = new URL(testUrl);
  const loopbackHosts = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);
  const testDatabaseName = decodeURIComponent(
    testDatabase.pathname.slice(1)
  );

  if (!loopbackHosts.has(testDatabase.hostname)) {
    throw new Error(
      'DATABASE_URL_TEST must use a loopback host. Remote databases are not allowed for integration tests.',
    );
  }

  if (!testDatabaseName.endsWith('_test')) {
    throw new Error(
      'DATABASE_URL_TEST must target a database whose name ends with "_test".',
    );
  }

  const developmentIsLoopback = loopbackHosts.has(
    developmentDatabase.hostname,
  );
  const sameHost =
    developmentDatabase.hostname === testDatabase.hostname ||
    (developmentIsLoopback && loopbackHosts.has(testDatabase.hostname));
  const sameDatabase =
    sameHost &&
    (developmentDatabase.port || '5432') ===
      (testDatabase.port || '5432') &&
    developmentDatabase.pathname === testDatabase.pathname;

  if (sameDatabase) {
    throw new Error(
      'DATABASE_URL_TEST must point to a database separate from DATABASE_URL.',
    );
  }
}

describe('payment persistence integration', () => {
  let prisma: PrismaService | undefined;
  let originalDatabaseUrl: string | undefined;
  let clientId: string | undefined;
  let providerId: string | undefined;
  let otherClientId: string | undefined;
  let paymentService: PaymentService | undefined;
  let requestId: string | undefined;
  let proposalId: string | undefined;
  let contractId: string | undefined;

  beforeAll(async () => {
    originalDatabaseUrl = process.env.DATABASE_URL;
    assertSafeTestDatabase(developmentDatabaseUrl, testDatabaseUrl);

    process.env.DATABASE_URL = testDatabaseUrl;
    prisma = new PrismaService();
    await prisma.$connect();

    const client = await prisma.user.create({
      data: {
        fullName: 'Payment Integration Client',
        email: `${prefix}-client@example.test`,
        emailNormalized: `${prefix}-client@example.test`,
        passwordHash: '$argon2id$synthetic-integration-hash',
        role: 'CLIENT',
      },
    });
    clientId = client.id;

    const provider = await prisma.user.create({
      data: {
        fullName: 'Payment Integration Provider',
        email: `${prefix}-provider@example.test`,
        emailNormalized: `${prefix}-provider@example.test`,
        passwordHash: '$argon2id$synthetic-integration-hash',
        role: 'PROVIDER',
      },
    });
    providerId = provider.id;

    const otherClient = await prisma.user.create({
      data: {
        fullName: 'Payment Integration Other Client',
        email: `${prefix}-other-client@example.test`,
        emailNormalized: `${prefix}-other-client@example.test`,
        passwordHash: '$argon2id$synthetic-integration-hash',
        role: 'CLIENT',
      },
    });
    otherClientId = otherClient.id;

    const now = fixedNow;
    const request = await prisma.serviceRequest.create({
      data: {
        clientId,
        title: 'Payment integration test request',
        description: 'Synthetic request used only by automated integration tests.',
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
        description: 'Synthetic accepted proposal used by integration tests.',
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
    paymentService = new PaymentService(
      prisma,
      gateway as unknown as PaymentGatewayService,
      new NotificationService(prisma),
    );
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
      const userIds = [clientId, providerId, otherClientId].filter((value): value is string =>
        Boolean(value),
      );
      if (userIds.length > 0) {
        await prisma.notification.deleteMany({
          where: { userId: { in: userIds } },
        });
      }
      const cleanupUserIds = [clientId, providerId, otherClientId].filter((value): value is string =>
        Boolean(value),
      );
      if (cleanupUserIds.length > 0) {
        await prisma.user.deleteMany({ where: { id: { in: cleanupUserIds } } });
      }
      await prisma.$disconnect();
    }
    if (originalDatabaseUrl) process.env.DATABASE_URL = originalDatabaseUrl;
    else delete process.env.DATABASE_URL;
  });

  beforeEach(() => {
    gateway.createPayment.mockReset();
    gateway.performAction.mockReset();
    gateway.createPayment.mockResolvedValue(
      gatewayResponse('payments-pending', 'pending'),
    );
    gateway.performAction.mockResolvedValue(
      gatewayResponse('payments-approved', 'approved'),
    );
  });

  afterEach(async () => {
    if (!prisma || !contractId) return;

    const payments = await prisma.payment.findMany({
      where: { contractId },
      select: { id: true },
    });
    await prisma.notification.deleteMany({
      where: {
        userId: { in: [clientId!, providerId!, otherClientId!] },
      },
    });
    await prisma.paymentAttempt.deleteMany({
      where: { paymentId: { in: payments.map((payment) => payment.id) } },
    });
    await prisma.payment.deleteMany({ where: { contractId } });
    await prisma.contract.update({
      where: { id: contractId },
      data: {
        status: 'AWAITING_INITIAL_PAYMENT',
        initialPaymentDueAt: new Date(Date.now() + 86_400_000),
      },
    });
  });

  async function createInitialPayment(dueAt = new Date(Date.now() + 86_400_000)) {
    if (!prisma || !contractId) {
      throw new Error('Payment integration setup did not run.');
    }
    return prisma.payment.create({
      data: {
        contractId,
        stage: 'INITIAL',
        amountCents: 6_275,
        status: 'PENDING',
        dueAt,
      },
    });
  }

  it('persists two payment stages and enforces database uniqueness constraints', async () => {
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

  it('creates and persists a payment attempt through PaymentService', async () => {
    if (!prisma || !paymentService || !clientId || !contractId) {
      throw new Error('Payment integration setup did not run.');
    }
    const payment = await createInitialPayment();

    const result = await paymentService.createAttempt(
      clientId,
      contractId,
      'INITIAL',
      'PIX',
      fixedNow,
    );

    expect(result).toMatchObject({
      id: expect.any(String),
      attemptNumber: 1,
      method: 'PIX',
      status: 'PENDING',
      environment: 'staging',
      simulated: true,
    });
    expect(gateway.createPayment).toHaveBeenCalledWith(
      expect.objectContaining({
        amountCents: 6_275,
        method: 'pix',
      }),
    );

    const persistedAttempt = await prisma.paymentAttempt.findUniqueOrThrow({
      where: { id: result.id },
    });
    expect(persistedAttempt).toMatchObject({
      paymentId: payment.id,
      attemptNumber: 1,
      method: 'PIX',
      status: 'PENDING',
      gatewayPaymentId: 'payments-pending',
      environment: 'staging',
      simulated: true,
    });
  });

  it('persists a Staging approval and advances the initial contract', async () => {
    if (!prisma || !paymentService || !clientId || !contractId) {
      throw new Error('Payment integration setup did not run.');
    }
    const payment = await createInitialPayment();
    const attempt = await paymentService.createAttempt(
      clientId,
      contractId,
      'INITIAL',
      'PIX',
      fixedNow,
    );

    const result = await paymentService.simulateAction(
      clientId,
      payment.id,
      attempt.id,
      'approve',
      fixedNow,
    );

    expect(result.status).toBe('PAID');
    await expect(
      prisma.payment.findUniqueOrThrow({ where: { id: payment.id } }),
    ).resolves.toMatchObject({ status: 'PAID', paidAt: fixedNow });
    await expect(
      prisma.contract.findUniqueOrThrow({ where: { id: contractId } }),
    ).resolves.toMatchObject({ status: 'IN_PROGRESS' });
    await expect(
      prisma.notification.count({
        where: {
          userId: { in: [clientId, providerId!] },
          type: 'PAYMENT_CONFIRMED',
          resourceId: contractId,
        },
      }),
    ).resolves.toBe(2);
    expect(gateway.performAction).toHaveBeenCalledWith(
      'payments-pending',
      'approve',
    );
  });

  it('records a declined attempt and permits a sequential retry', async () => {
    if (!prisma || !paymentService || !clientId || !contractId) {
      throw new Error('Payment integration setup did not run.');
    }
    const payment = await createInitialPayment();
    gateway.createPayment.mockResolvedValueOnce(
      gatewayResponse('payments-declined', 'declined'),
    );

    const declined = await paymentService.createAttempt(
      clientId,
      contractId,
      'INITIAL',
      'CARD',
      fixedNow,
    );
    expect(declined).toMatchObject({
      attemptNumber: 1,
      method: 'CARD',
      status: 'FAILED',
    });
    await expect(
      prisma.payment.findUniqueOrThrow({ where: { id: payment.id } }),
    ).resolves.toMatchObject({ status: 'FAILED' });

    const retry = await paymentService.createAttempt(
      clientId,
      contractId,
      'INITIAL',
      'PIX',
      fixedNow,
    );
    expect(retry).toMatchObject({
      attemptNumber: 2,
      method: 'PIX',
      status: 'PENDING',
    });
  });

  it('rejects provider and non-owning client attempts before calling the gateway', async () => {
    if (!paymentService || !providerId || !otherClientId || !contractId) {
      throw new Error('Payment integration setup did not run.');
    }
    await createInitialPayment();

    await expect(
      paymentService.createAttempt(
        providerId,
        contractId,
        'INITIAL',
        'PIX',
        fixedNow,
      ),
    ).rejects.toThrow('Only active clients can manage payments.');

    await expect(
      paymentService.createAttempt(
        otherClientId,
        contractId,
        'INITIAL',
        'PIX',
        fixedNow,
      ),
    ).rejects.toThrow('Payment not found.');

    expect(gateway.createPayment).not.toHaveBeenCalled();
  });

  it('rejects an expired initial payment deadline and an incompatible contract state', async () => {
    if (!prisma || !paymentService || !clientId || !contractId) {
      throw new Error('Payment integration setup did not run.');
    }
    const payment = await createInitialPayment(
      new Date(fixedNow.getTime() - 1),
    );

    await expect(
      paymentService.createAttempt(
        clientId,
        contractId,
        'INITIAL',
        'PIX',
        fixedNow,
      ),
    ).rejects.toThrow('The initial payment deadline has passed.');

    await prisma.payment.update({
      where: { id: payment.id },
      data: { dueAt: new Date(fixedNow.getTime() + 86_400_000) },
    });
    await prisma.contract.update({
      where: { id: contractId },
      data: { status: 'IN_PROGRESS' },
    });

    await expect(
      paymentService.createAttempt(
        clientId,
        contractId,
        'INITIAL',
        'PIX',
        fixedNow,
      ),
    ).rejects.toThrow(
      'This payment stage is not available for the contract state.',
    );
    expect(gateway.createPayment).not.toHaveBeenCalled();
  });

  it('prevents a second active attempt for the same payment stage', async () => {
    if (!paymentService || !clientId || !contractId) {
      throw new Error('Payment integration setup did not run.');
    }
    await createInitialPayment();

    const first = await paymentService.createAttempt(
      clientId,
      contractId,
      'INITIAL',
      'PIX',
      fixedNow,
    );
    expect(first.attemptNumber).toBe(1);

    await expect(
      paymentService.createAttempt(
        clientId,
        contractId,
        'INITIAL',
        'CARD',
        fixedNow,
      ),
    ).rejects.toThrow('Finish the active payment attempt before retrying.');
    expect(gateway.createPayment).toHaveBeenCalledTimes(1);
  });

  it('marks the attempt and payment as failed when the gateway is unavailable', async () => {
    if (!prisma || !paymentService || !clientId || !contractId) {
      throw new Error('Payment integration setup did not run.');
    }
    const payment = await createInitialPayment();
    gateway.createPayment.mockRejectedValueOnce(
      new Error('Simulated gateway outage'),
    );

    await expect(
      paymentService.createAttempt(
        clientId,
        contractId,
        'INITIAL',
        'PIX',
        fixedNow,
      ),
    ).rejects.toThrow('Simulated gateway outage');

    await expect(
      prisma.payment.findUniqueOrThrow({ where: { id: payment.id } }),
    ).resolves.toMatchObject({ status: 'FAILED' });
    await expect(
      prisma.paymentAttempt.findFirstOrThrow({
        where: { paymentId: payment.id },
      }),
    ).resolves.toMatchObject({
      status: 'FAILED',
      gatewayStatus: 'gateway_error',
    });
  });

});
