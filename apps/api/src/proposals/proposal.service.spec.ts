import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProposalService } from './proposal.service.js';
import { NotificationService } from '../notifications/notification.service.js';

const clientId = '123e4567-e89b-42d3-a456-426614174000';
const providerId = '123e4567-e89b-42d3-a456-426614174001';
const requestId = '123e4567-e89b-42d3-a456-426614174002';
const proposalId = '123e4567-e89b-42d3-a456-426614174003';
const now = new Date('2026-11-30T12:00:00.000Z');
const future = new Date('2026-12-10T12:00:00.000Z');
const input = {
  amountCents: 125_500,
  description: 'Instalação e configuração de rede.',
  estimatedCompletionAt: '2026-12-10T12:00:00.000Z',
  notes: 'Materiais básicos incluídos.',
};

describe('ProposalService', () => {
  let prisma: {
    user: { findUnique: ReturnType<typeof vi.fn> };
    $transaction: ReturnType<typeof vi.fn>;
  };
  let transaction: {
    $queryRaw: ReturnType<typeof vi.fn>;
    providerProfile: { findUnique: ReturnType<typeof vi.fn> };
    user: { findUnique: ReturnType<typeof vi.fn> };
    serviceRequest: {
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    proposal: {
      create: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
    };
    proposalVersion: { create: ReturnType<typeof vi.fn> };
    contract: { create: ReturnType<typeof vi.fn> };
    payment: { create: ReturnType<typeof vi.fn> };
    notification: { upsert: ReturnType<typeof vi.fn> };
  };
  let serviceRequests: { expireDueRequests: ReturnType<typeof vi.fn> };
  let service: ProposalService;

  beforeEach(() => {
    transaction = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      providerProfile: {
        findUnique: vi.fn().mockResolvedValue({ isActive: true }),
      },
      user: { findUnique: vi.fn() },
      serviceRequest: {
        findUnique: vi.fn(),
        update: vi.fn().mockResolvedValue({ id: requestId }),
      },
      proposal: {
        create: vi.fn(),
        findUnique: vi.fn(),
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn(),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      proposalVersion: { create: vi.fn().mockResolvedValue({}) },
      contract: { create: vi.fn().mockResolvedValue({ id: 'contract-id' }) },
      payment: {
        create: vi.fn().mockResolvedValue({ id: 'initial-payment-id' }),
      },
      notification: {
        upsert: vi.fn().mockResolvedValue({ id: 'notification-id' }),
      },
    };
    prisma = {
      user: { findUnique: vi.fn() },
      $transaction: vi.fn(
        async (callback: (tx: typeof transaction) => unknown) =>
          callback(transaction),
      ),
    };
    serviceRequests = {
      expireDueRequests: vi.fn().mockResolvedValue({ count: 0 }),
    };
    service = new ProposalService(
      prisma as never,
      serviceRequests as never,
      new NotificationService(prisma as never),
    );
  });

  it('creates a pending proposal for an open request as an active provider', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: providerId,
      role: 'PROVIDER',
      status: 'ACTIVE',
    });
    transaction.serviceRequest.findUnique.mockResolvedValue({
      id: requestId,
      clientId,
      title: 'Instalação de rede',
      status: 'OPEN',
      expiresAt: future,
    });
    transaction.proposal.create.mockImplementation(({ data }) =>
      Promise.resolve({ id: proposalId, ...data }),
    );

    const result = await service.create(providerId, requestId, input, now);

    expect(result.status).toBe('PENDING');
    expect(transaction.notification.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          type: 'PROPOSAL_RECEIVED',
          userId: clientId,
          resourceId: requestId,
        }),
      }),
    );
    expect(transaction.proposal.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          serviceRequestId: requestId,
          providerId,
          amountCents: input.amountCents,
          status: 'PENDING',
        }),
      }),
    );
  });

  it('rejects new proposals when the provider public profile is inactive', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: providerId,
      role: 'PROVIDER',
      status: 'ACTIVE',
    });
    transaction.providerProfile.findUnique.mockResolvedValue({
      isActive: false,
    });

    await expect(
      service.create(providerId, requestId, input, now),
    ).rejects.toThrow(
      'Activate your public profile before sending new proposals.',
    );
    expect(transaction.proposal.create).not.toHaveBeenCalled();
    expect(transaction.serviceRequest.findUnique).not.toHaveBeenCalled();
  });

  it('rejects proposals when the request is no longer open', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: providerId,
      role: 'PROVIDER',
      status: 'ACTIVE',
    });
    transaction.serviceRequest.findUnique.mockResolvedValue({
      id: requestId,
      status: 'CANCELLED',
      expiresAt: future,
    });

    await expect(
      service.create(providerId, requestId, input, now),
    ).rejects.toThrow('This service request is no longer accepting proposals.');
    expect(transaction.proposal.create).not.toHaveBeenCalled();
  });

  it('rejects a second active proposal by the same provider', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: providerId,
      role: 'PROVIDER',
      status: 'ACTIVE',
    });
    transaction.serviceRequest.findUnique.mockResolvedValue({
      id: requestId,
      status: 'OPEN',
      expiresAt: future,
    });
    transaction.proposal.create.mockRejectedValue({ code: 'P2002' });

    await expect(
      service.create(providerId, requestId, input, now),
    ).rejects.toThrow(
      'You already have an active proposal for this service request.',
    );
  });

  it('preserves the previous proposal version before editing', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: providerId,
      role: 'PROVIDER',
      status: 'ACTIVE',
    });
    transaction.proposal.findUnique
      .mockResolvedValueOnce({ serviceRequestId: requestId })
      .mockResolvedValueOnce({
        id: proposalId,
        serviceRequestId: requestId,
        providerId,
        amountCents: 100_000,
        description: 'Descrição anterior',
        estimatedCompletionAt: future,
        notes: null,
        status: 'PENDING',
        version: 2,
      });
    transaction.serviceRequest.findUnique.mockResolvedValue({
      status: 'OPEN',
      expiresAt: future,
    });
    transaction.proposal.update.mockResolvedValue({ id: proposalId });

    await service.update(providerId, proposalId, input, now);

    expect(transaction.proposalVersion.create).toHaveBeenCalledWith({
      data: {
        proposalId,
        versionNumber: 2,
        amountCents: 100_000,
        description: 'Descrição anterior',
        estimatedCompletionAt: future,
        notes: null,
        changedAt: now,
      },
    });
    expect(transaction.proposal.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          amountCents: input.amountCents,
          version: { increment: 1 },
        }),
      }),
    );
  });

  it('atomically accepts one proposal, rejects the others and creates a contract', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: clientId,
      role: 'CLIENT',
      status: 'ACTIVE',
    });
    transaction.proposal.findUnique
      .mockResolvedValueOnce({ serviceRequestId: requestId })
      .mockResolvedValueOnce({
        id: proposalId,
        serviceRequestId: requestId,
        providerId,
        amountCents: 125_500,
        status: 'PENDING',
      });
    transaction.serviceRequest.findUnique.mockResolvedValue({
      id: requestId,
      clientId,
      status: 'OPEN',
      expiresAt: future,
    });
    transaction.user.findUnique.mockResolvedValue({
      role: 'PROVIDER',
      status: 'ACTIVE',
    });
    transaction.proposal.update.mockResolvedValue({
      id: proposalId,
      status: 'ACCEPTED',
    });
    transaction.proposal.findMany.mockResolvedValue([
      {
        id: '123e4567-e89b-42d3-a456-426614174009',
        providerId: '123e4567-e89b-42d3-a456-426614174010',
      },
    ]);
    transaction.contract.create.mockImplementation(({ data }) =>
      Promise.resolve({ id: 'contract-id', ...data }),
    );

    const result = await service.accept(clientId, proposalId, now);

    expect(transaction.proposal.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: proposalId },
        data: { status: 'ACCEPTED' },
      }),
    );
    expect(transaction.proposal.updateMany).toHaveBeenCalledWith({
      where: {
        serviceRequestId: requestId,
        id: { not: proposalId },
        status: 'PENDING',
      },
      data: { status: 'REJECTED' },
    });
    expect(transaction.serviceRequest.update).toHaveBeenCalledWith({
      where: { id: requestId },
      data: { status: 'CONTRACTED' },
    });
    expect(result.contract.initialPaymentDueAt).toEqual(
      new Date(now.getTime() + 24 * 60 * 60_000),
    );
    expect(result.contract.totalAmountCents).toBe(125_500);
    expect(transaction.notification.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          type: 'PROPOSAL_ACCEPTED',
          userId: providerId,
          resourceType: 'CONTRACT',
        }),
      }),
    );
    expect(transaction.notification.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          type: 'PROPOSAL_REJECTED',
          userId: '123e4567-e89b-42d3-a456-426614174010',
          resourceId: '123e4567-e89b-42d3-a456-426614174009',
        }),
      }),
    );
    expect(transaction.payment.create).toHaveBeenCalledWith({
      data: {
        contractId: 'contract-id',
        stage: 'INITIAL',
        amountCents: 62_750,
        status: 'PENDING',
        dueAt: result.contract.initialPaymentDueAt,
      },
    });
  });

  it('allows the owning client to reject a pending proposal', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: clientId,
      role: 'CLIENT',
      status: 'ACTIVE',
    });
    transaction.proposal.findUnique
      .mockResolvedValueOnce({ serviceRequestId: requestId })
      .mockResolvedValueOnce({
        id: proposalId,
        serviceRequestId: requestId,
        providerId,
        status: 'PENDING',
      });
    transaction.serviceRequest.findUnique.mockResolvedValue({
      clientId,
      status: 'OPEN',
      expiresAt: future,
    });
    transaction.proposal.update.mockResolvedValue({
      id: proposalId,
      status: 'REJECTED',
    });

    const result = await service.reject(clientId, proposalId, now);

    expect(result.status).toBe('REJECTED');
    expect(transaction.notification.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          type: 'PROPOSAL_REJECTED',
          userId: providerId,
          resourceId: proposalId,
        }),
      }),
    );
    expect(transaction.proposal.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: 'REJECTED' } }),
    );
  });

  it('allows the proposal owner to withdraw a pending proposal', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: providerId,
      role: 'PROVIDER',
      status: 'ACTIVE',
    });
    transaction.proposal.findUnique
      .mockResolvedValueOnce({ serviceRequestId: requestId })
      .mockResolvedValueOnce({
        id: proposalId,
        serviceRequestId: requestId,
        providerId,
        status: 'PENDING',
      });
    transaction.serviceRequest.findUnique.mockResolvedValue({
      clientId,
      status: 'OPEN',
      expiresAt: future,
    });
    transaction.proposal.update.mockResolvedValue({
      id: proposalId,
      status: 'WITHDRAWN',
    });

    const result = await service.withdraw(providerId, proposalId, now);

    expect(result.status).toBe('WITHDRAWN');
    expect(transaction.proposal.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: 'WITHDRAWN' } }),
    );
  });

  it('rejects a proposal only for the owning client', async () => {
    const anotherClient = '123e4567-e89b-42d3-a456-426614174099';
    prisma.user.findUnique.mockResolvedValue({
      id: anotherClient,
      role: 'CLIENT',
      status: 'ACTIVE',
    });
    transaction.proposal.findUnique
      .mockResolvedValueOnce({ serviceRequestId: requestId })
      .mockResolvedValueOnce({
        id: proposalId,
        serviceRequestId: requestId,
        providerId,
        status: 'PENDING',
      });
    transaction.serviceRequest.findUnique.mockResolvedValue({
      clientId,
      status: 'OPEN',
      expiresAt: future,
    });

    await expect(
      service.reject(anotherClient, proposalId, now),
    ).rejects.toThrow('Proposal not found.');
    expect(transaction.proposal.update).not.toHaveBeenCalled();
  });
});
