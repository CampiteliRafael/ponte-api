import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PaymentService } from './payment.service.js';
import { NotificationService } from '../notifications/notification.service.js';

const clientId = '123e4567-e89b-42d3-a456-426614174000';
const providerId = '123e4567-e89b-42d3-a456-426614174001';
const contractId = '123e4567-e89b-42d3-a456-426614174002';
const paymentId = '123e4567-e89b-42d3-a456-426614174003';
const attemptId = '123e4567-e89b-42d3-a456-426614174004';
const now = new Date('2026-11-30T12:00:00.000Z');
const dueAt = new Date('2026-12-01T12:00:00.000Z');

const pendingGatewayResponse = {
  id: 'payments_demo',
  status: 'pending' as const,
  environment: 'staging' as const,
  simulated: true as const,
  createdAt: now.toISOString(),
};

describe('PaymentService', () => {
  type MockFunction = ReturnType<typeof vi.fn>;
  let prisma: {
    user: { findUnique: MockFunction };
    payment: { findUniqueOrThrow: MockFunction };
    paymentAttempt: { findFirst: MockFunction; updateMany: MockFunction };
    contract: { findMany: MockFunction; updateMany: MockFunction };
    $transaction: MockFunction;
  };
  let transaction: {
    $queryRaw: MockFunction;
    payment: {
      findUnique: MockFunction;
      update: MockFunction;
      updateMany: MockFunction;
    };
    paymentAttempt: {
      create: MockFunction;
      findUnique: MockFunction;
      findUniqueOrThrow: MockFunction;
      update: MockFunction;
      updateMany: MockFunction;
    };
    contract: {
      updateMany: MockFunction;
      update: MockFunction;
      findUnique: MockFunction;
    };
    proposal: { update: MockFunction };
    serviceRequest: { update: MockFunction };
    notification: { upsert: MockFunction };
  };
  let gateway: {
    createPayment: MockFunction;
    performAction: MockFunction;
  };
  let service: PaymentService;

  beforeEach(() => {
    transaction = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      payment: {
        findUnique: vi.fn().mockResolvedValue({
          id: paymentId,
          contractId,
          stage: 'INITIAL',
          amountCents: 62_750,
          status: 'PENDING',
          dueAt,
          contract: {
            clientId,
            providerId,
            status: 'AWAITING_INITIAL_PAYMENT',
          },
          attempts: [],
        }),
        update: vi.fn().mockResolvedValue({}),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      paymentAttempt: {
        create: vi.fn().mockResolvedValue({
          id: attemptId,
          paymentId,
          attemptNumber: 1,
          gatewayReference: 'jf-payment-1',
          status: 'PROCESSING',
        }),
        findUnique: vi.fn().mockResolvedValue({
          id: attemptId,
          paymentId,
          status: 'PROCESSING',
          payment: {
            id: paymentId,
            stage: 'INITIAL',
            contractId,
            status: 'PENDING',
            contract: {
              id: contractId,
              clientId,
              providerId,
              status: 'AWAITING_INITIAL_PAYMENT',
            },
          },
        }),
        findUniqueOrThrow: vi.fn().mockResolvedValue({
          id: attemptId,
          paymentId,
          attemptNumber: 1,
          method: 'PIX',
          status: 'PENDING',
          environment: 'staging',
          simulated: true,
          createdAt: now,
          completedAt: null,
        }),
        update: vi.fn().mockResolvedValue({}),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      contract: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        update: vi.fn().mockResolvedValue({}),
        findUnique: vi.fn(),
      },
      proposal: { update: vi.fn().mockResolvedValue({}) },
      serviceRequest: { update: vi.fn().mockResolvedValue({}) },
      notification: {
        upsert: vi.fn().mockResolvedValue({ id: 'notification-id' }),
      },
    };
    prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue({
          role: 'CLIENT',
          status: 'ACTIVE',
        }),
      },
      payment: {
        findUniqueOrThrow: vi.fn().mockResolvedValue({ amountCents: 62_750 }),
      },
      paymentAttempt: {
        findFirst: vi.fn(),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      contract: {
        findMany: vi.fn().mockResolvedValue([]),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      $transaction: vi.fn(
        async (callback: (tx: typeof transaction) => unknown) =>
          callback(transaction),
      ),
    };
    gateway = {
      createPayment: vi.fn().mockResolvedValue(pendingGatewayResponse),
      performAction: vi.fn().mockResolvedValue({
        ...pendingGatewayResponse,
        status: 'approved',
      }),
    };
    service = new PaymentService(
      prisma as never,
      gateway as never,
      new NotificationService(prisma as never),
    );
  });

  it('creates one local attempt and sends its amount and method to Staging', async () => {
    await service.createAttempt(clientId, contractId, 'INITIAL', 'PIX', now);

    expect(transaction.paymentAttempt.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          paymentId,
          attemptNumber: 1,
          method: 'PIX',
          status: 'PROCESSING',
        }),
      }),
    );
    expect(gateway.createPayment).toHaveBeenCalledWith(
      expect.objectContaining({
        amountCents: 62_750,
        method: 'pix',
      }),
    );
    expect(transaction.paymentAttempt.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: attemptId },
        data: expect.objectContaining({
          status: 'PENDING',
          gatewayPaymentId: 'payments_demo',
          simulated: true,
        }),
      }),
    );
  });

  it('does not create a second active attempt for the same payment stage', async () => {
    transaction.payment.findUnique.mockResolvedValueOnce({
      id: paymentId,
      amountCents: 62_750,
      status: 'PENDING',
      dueAt,
      contract: { clientId, status: 'AWAITING_INITIAL_PAYMENT' },
      attempts: [{ attemptNumber: 1, status: 'PENDING' }],
    });

    await expect(
      service.createAttempt(clientId, contractId, 'INITIAL', 'CARD', now),
    ).rejects.toThrow('Finish the active payment attempt');
    expect(transaction.paymentAttempt.create).not.toHaveBeenCalled();
    expect(gateway.createPayment).not.toHaveBeenCalled();
  });

  it('allows the client to pay the final balance after its reminder deadline', async () => {
    transaction.payment.findUnique.mockResolvedValueOnce({
      id: paymentId,
      contractId,
      stage: 'FINAL',
      amountCents: 62_751,
      status: 'PENDING',
      dueAt: new Date(now.getTime() - 1),
      contract: { clientId, status: 'AWAITING_FINAL_PAYMENT' },
      attempts: [],
    });
    prisma.payment.findUniqueOrThrow.mockResolvedValueOnce({
      amountCents: 62_751,
    });

    await service.createAttempt(clientId, contractId, 'FINAL', 'CARD', now);

    expect(gateway.createPayment).toHaveBeenCalledWith(
      expect.objectContaining({
        amountCents: 62_751,
        method: 'card',
      }),
    );
  });

  it('requires the owning client before simulating an approval', async () => {
    prisma.paymentAttempt.findFirst.mockResolvedValue({
      id: attemptId,
      paymentId,
      status: 'PENDING',
      gatewayPaymentId: 'payments_demo',
      payment: { contract: { clientId: providerId } },
    });

    await expect(
      service.simulateAction(clientId, paymentId, attemptId, 'approve', now),
    ).rejects.toThrow('Payment attempt not found.');
    expect(gateway.performAction).not.toHaveBeenCalled();
  });

  it('persists simulated approval and advances the initial contract to IN_PROGRESS', async () => {
    prisma.paymentAttempt.findFirst.mockResolvedValue({
      id: attemptId,
      paymentId,
      status: 'PENDING',
      gatewayPaymentId: 'payments_demo',
      payment: { contract: { clientId } },
    });
    gateway.performAction.mockResolvedValue({
      ...pendingGatewayResponse,
      status: 'approved',
    });

    await service.simulateAction(
      clientId,
      paymentId,
      attemptId,
      'approve',
      now,
    );

    expect(prisma.paymentAttempt.updateMany).toHaveBeenCalledWith({
      where: { id: attemptId, paymentId, status: 'PENDING' },
      data: { status: 'PROCESSING' },
    });
    expect(gateway.performAction).toHaveBeenCalledWith(
      'payments_demo',
      'approve',
    );
    expect(transaction.payment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: paymentId },
        data: { status: 'PAID', paidAt: now },
      }),
    );
    expect(transaction.contract.updateMany).toHaveBeenCalledWith({
      where: {
        id: contractId,
        status: 'AWAITING_INITIAL_PAYMENT',
      },
      data: { status: 'IN_PROGRESS' },
    });
    expect(transaction.notification.upsert).toHaveBeenCalledTimes(2);
  });

  it('notifies the client when a Staging payment attempt is declined', async () => {
    prisma.paymentAttempt.findFirst.mockResolvedValue({
      id: attemptId,
      paymentId,
      status: 'PENDING',
      gatewayPaymentId: 'payments_demo',
      payment: { contract: { clientId } },
    });
    gateway.performAction.mockResolvedValue({
      ...pendingGatewayResponse,
      status: 'declined',
    });

    await service.simulateAction(
      clientId,
      paymentId,
      attemptId,
      'decline',
      now,
    );

    expect(transaction.notification.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          type: 'PAYMENT_FAILED',
          userId: clientId,
          resourceId: contractId,
        }),
      }),
    );
  });

  it('cancels an unpaid initial contract after the deadline and reopens a still-valid request', async () => {
    const requestId = '123e4567-e89b-42d3-a456-426614174005';
    prisma.contract.findMany.mockResolvedValue([{ id: contractId }]);
    transaction.contract.findUnique.mockResolvedValue({
      id: contractId,
      status: 'AWAITING_INITIAL_PAYMENT',
      initialPaymentDueAt: new Date(now.getTime() - 1),
      serviceRequest: {
        id: requestId,
        status: 'CONTRACTED',
        expiresAt: dueAt,
      },
      proposal: { id: 'proposal-id', status: 'ACCEPTED' },
      payments: [
        {
          id: paymentId,
          status: 'PENDING',
          attempts: [],
        },
      ],
    });
    prisma.contract.updateMany.mockResolvedValue({ count: 0 });

    const result = await service.processDueDeadlines(now);

    expect(result.initialPaymentsExpired).toBe(1);
    expect(transaction.contract.update).toHaveBeenCalledWith({
      where: { id: contractId },
      data: { status: 'CANCELLED' },
    });
    expect(transaction.proposal.update).toHaveBeenCalledWith({
      where: { id: 'proposal-id' },
      data: { status: 'CANCELLED' },
    });
    expect(transaction.serviceRequest.update).toHaveBeenCalledWith({
      where: { id: requestId },
      data: { status: 'OPEN' },
    });
  });

  it('cancels a pending Staging attempt before expiring its initial contract', async () => {
    prisma.contract.findMany.mockResolvedValue([{ id: contractId }]);
    transaction.contract.findUnique.mockResolvedValue({
      id: contractId,
      status: 'AWAITING_INITIAL_PAYMENT',
      initialPaymentDueAt: new Date(now.getTime() - 1),
      serviceRequest: {
        id: '123e4567-e89b-42d3-a456-426614174005',
        status: 'CONTRACTED',
        expiresAt: dueAt,
      },
      proposal: { id: 'proposal-id', status: 'ACCEPTED' },
      payments: [
        {
          id: paymentId,
          status: 'PENDING',
          attempts: [
            {
              id: attemptId,
              status: 'PENDING',
              gatewayPaymentId: 'payments_demo',
            },
          ],
        },
      ],
    });
    gateway.performAction.mockResolvedValue({
      id: 'payments_demo',
      status: 'cancelled',
      environment: 'staging',
      simulated: true,
      createdAt: now.toISOString(),
    });

    const result = await service.processDueDeadlines(now);

    expect(result.initialPaymentsExpired).toBe(1);
    expect(gateway.performAction).toHaveBeenCalledWith(
      'payments_demo',
      'cancel',
    );
    expect(transaction.paymentAttempt.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: attemptId },
        data: expect.objectContaining({
          status: 'CANCELLED',
          gatewayStatus: 'cancelled',
          simulated: true,
        }),
      }),
    );
  });

  it('records a one-time reminder marker for overdue final payments without cancelling them', async () => {
    prisma.contract.updateMany.mockResolvedValue({ count: 1 });
    prisma.contract.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: contractId, clientId }]);
    const result = await service.processDueDeadlines(now);
    expect(result.finalPaymentRemindersCreated).toBe(1);
    expect(transaction.notification.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          type: 'FINAL_PAYMENT_OVERDUE',
          userId: clientId,
          resourceId: contractId,
        }),
      }),
    );
    expect(prisma.contract.updateMany).toHaveBeenCalledWith({
      where: {
        status: 'AWAITING_FINAL_PAYMENT',
        finalPaymentDueAt: { lte: now },
        finalPaymentReminderAt: null,
      },
      data: { finalPaymentReminderAt: now },
    });
  });
});
