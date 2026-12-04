import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ContractService } from './contract.service.js';
import { NotificationService } from '../notifications/notification.service.js';

const providerId = '123e4567-e89b-42d3-a456-426614174000';
const contractId = '123e4567-e89b-42d3-a456-426614174001';
const now = new Date('2026-11-30T12:00:00.000Z');

describe('ContractService', () => {
  type MockFunction = ReturnType<typeof vi.fn>;
  let prisma: {
    user: { findUnique: MockFunction };
    contract: { findMany: MockFunction };
    $transaction: MockFunction;
  };
  let transaction: {
    $queryRaw: MockFunction;
    contract: { findUnique: MockFunction; update: MockFunction };
    payment: { create: MockFunction };
    notification: { upsert: MockFunction };
  };
  let service: ContractService;

  beforeEach(() => {
    transaction = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      contract: {
        findUnique: vi.fn().mockResolvedValue({
          id: contractId,
          providerId,
          clientId: '123e4567-e89b-42d3-a456-426614174009',
          totalAmountCents: 125_501,
          status: 'IN_PROGRESS',
        }),
        update: vi.fn().mockResolvedValue({}),
      },
      payment: {
        create: vi.fn().mockResolvedValue({ id: 'final-payment-id' }),
      },
      notification: {
        upsert: vi.fn().mockResolvedValue({ id: 'notification-id' }),
      },
    };
    prisma = {
      user: {
        findUnique: vi.fn().mockResolvedValue({
          role: 'PROVIDER',
          status: 'ACTIVE',
        }),
      },
      contract: { findMany: vi.fn().mockResolvedValue([]) },
      $transaction: vi.fn(
        async (callback: (tx: typeof transaction) => unknown) =>
          callback(transaction),
      ),
    };
    service = new ContractService(
      prisma as never,
      new NotificationService(prisma as never),
    );
  });

  it('marks service completion and creates the exact remaining half for final payment', async () => {
    const result = await service.completeService(providerId, contractId, now);
    const dueAt = new Date(now.getTime() + 24 * 60 * 60_000);

    expect(transaction.contract.update).toHaveBeenCalledWith({
      where: { id: contractId },
      data: {
        status: 'AWAITING_FINAL_PAYMENT',
        completedAt: now,
        finalPaymentDueAt: dueAt,
        finalPaymentReminderAt: null,
      },
    });
    expect(transaction.payment.create).toHaveBeenCalledWith({
      data: {
        contractId,
        stage: 'FINAL',
        amountCents: 62_751,
        status: 'PENDING',
        dueAt,
      },
    });
    expect(transaction.notification.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          type: 'SERVICE_COMPLETED',
          resourceId: contractId,
          userId: '123e4567-e89b-42d3-a456-426614174009',
        }),
      }),
    );
    expect(result.status).toBe('AWAITING_FINAL_PAYMENT');
  });

  it('does not allow a provider to complete a contract that is not in progress', async () => {
    transaction.contract.findUnique.mockResolvedValueOnce({
      id: contractId,
      providerId,
      totalAmountCents: 1000,
      status: 'AWAITING_INITIAL_PAYMENT',
    });
    await expect(
      service.completeService(providerId, contractId, now),
    ).rejects.toThrow('Only contracts in progress');
    expect(transaction.payment.create).not.toHaveBeenCalled();
  });

  it('hides contracts from unrelated users', async () => {
    prisma.user.findUnique.mockResolvedValueOnce({
      role: 'CLIENT',
      status: 'ACTIVE',
    });
    await service.listMine(providerId);
    expect(prisma.contract.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { clientId: providerId } }),
    );
  });

  it('loads cancellation history on the contract for the marketplace view', async () => {
    prisma.user.findUnique.mockResolvedValueOnce({
      role: 'CLIENT',
      status: 'ACTIVE',
    });

    await service.listMine(providerId);

    expect(prisma.contract.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        select: expect.objectContaining({
          cancellationRequests: expect.objectContaining({
            select: expect.objectContaining({
              refunds: expect.any(Object),
            }),
          }),
          payments: expect.objectContaining({
            select: expect.not.objectContaining({
              cancellationRequests: expect.anything(),
            }),
          }),
        }),
      }),
    );
  });
});
