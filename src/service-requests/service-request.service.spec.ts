import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ServiceRequestService } from './service-request.service.js';

const clientId = '123e4567-e89b-42d3-a456-426614174000';
const providerId = '123e4567-e89b-42d3-a456-426614174001';
const requestInput = {
  title: 'Instalação de rede',
  description: 'Preciso instalar pontos de rede em casa.',
  category: 'TECHNOLOGY' as const,
  mode: 'IN_PERSON' as const,
  city: 'Campo Grande',
  state: 'MS',
  desiredExecutionAt: '2026-12-15T12:00:00.000Z',
};

describe('ServiceRequestService', () => {
  let transaction: {
    $queryRaw: ReturnType<typeof vi.fn>;
    serviceRequest: {
      updateMany: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    proposal: { updateMany: ReturnType<typeof vi.fn> };
  };
  let prisma: {
    user: { findUnique: ReturnType<typeof vi.fn> };
    serviceRequest: {
      create: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
    };
    serviceRequestAttachment: { findFirst: ReturnType<typeof vi.fn> };
    $transaction: ReturnType<typeof vi.fn>;
  };
  let service: ServiceRequestService;

  beforeEach(() => {
    transaction = {
      $queryRaw: vi.fn().mockResolvedValue([]),
      serviceRequest: {
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      proposal: { updateMany: vi.fn().mockResolvedValue({ count: 0 }) },
    };
    prisma = {
      user: { findUnique: vi.fn() },
      serviceRequest: {
        create: vi.fn(),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        findMany: vi.fn(),
        count: vi.fn(),
        findUnique: vi.fn(),
      },
      serviceRequestAttachment: { findFirst: vi.fn() },
      $transaction: vi.fn((operation: unknown) =>
        typeof operation === 'function'
          ? operation(transaction)
          : Promise.all(operation as Promise<unknown>[]),
      ),
    };
    service = new ServiceRequestService(prisma as never);
  });

  it('creates an open request with the seven-day validity window', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'CLIENT',
      status: 'ACTIVE',
    });
    prisma.serviceRequest.create.mockImplementation(({ data }) =>
      Promise.resolve(data),
    );
    const now = new Date('2026-11-30T12:00:00.000Z');

    const result = await service.create(clientId, requestInput, [], now);

    expect(result.status).toBe('OPEN');
    expect(result.publishedAt).toEqual(now);
    expect(result.expiresAt).toEqual(new Date('2026-12-07T12:00:00.000Z'));
    expect(prisma.serviceRequest.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          clientId,
          category: 'TECHNOLOGY',
          mode: 'IN_PERSON',
        }),
      }),
    );
  });

  it('stores validated PDF attachments with private metadata', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'CLIENT',
      status: 'ACTIVE',
    });
    prisma.serviceRequest.create.mockImplementation(({ data }) =>
      Promise.resolve(data),
    );
    const fileBuffer = Buffer.from('%PDF-1.4');

    await service.create(clientId, requestInput, [
      {
        originalname: '../reference.pdf',
        mimetype: 'application/pdf',
        size: fileBuffer.byteLength,
        buffer: fileBuffer,
      },
    ]);

    expect(prisma.serviceRequest.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          attachments: {
            create: [
              expect.objectContaining({
                originalName: 'reference.pdf',
                mimeType: 'application/pdf',
                sizeBytes: fileBuffer.byteLength,
                content: new Uint8Array(fileBuffer),
              }),
            ],
          },
        }),
      }),
    );
  });

  it('rejects attachments with a mismatched file signature', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'CLIENT',
      status: 'ACTIVE',
    });
    const fileBuffer = Buffer.from('not a PDF');

    await expect(
      service.create(clientId, requestInput, [
        {
          originalname: 'fake.pdf',
          mimetype: 'application/pdf',
          size: fileBuffer.byteLength,
          buffer: fileBuffer,
        },
      ]),
    ).rejects.toThrow('Attachment content does not match its file type.');
  });

  it('rejects provider accounts from creating requests', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'PROVIDER',
      status: 'ACTIVE',
    });

    await expect(service.create(clientId, requestInput)).rejects.toThrow(
      'Only active clients can create service requests.',
    );
    expect(prisma.serviceRequest.create).not.toHaveBeenCalled();
  });

  it('requires city and state for in-person requests', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'CLIENT',
      status: 'ACTIVE',
    });

    await expect(
      service.create(clientId, { ...requestInput, city: '', state: '' }),
    ).rejects.toThrow('City and state are required for in-person services.');
  });

  it('allows remote requests without a location', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'CLIENT',
      status: 'ACTIVE',
    });
    prisma.serviceRequest.create.mockImplementation(({ data }) =>
      Promise.resolve(data),
    );

    const result = await service.create(clientId, {
      ...requestInput,
      mode: 'REMOTE',
      city: null,
      state: null,
    });

    expect(result.mode).toBe('REMOTE');
    expect(result.city).toBeNull();
    expect(result.state).toBeNull();
  });

  it('filters provider discovery to open requests and applies supported filters', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'PROVIDER',
      status: 'ACTIVE',
    });
    prisma.serviceRequest.findMany.mockResolvedValue([]);
    prisma.serviceRequest.count.mockResolvedValue(0);

    await service.list(clientId, {
      category: 'TECHNOLOGY',
      mode: 'REMOTE',
      page: '2',
      pageSize: '10',
    });

    expect(prisma.serviceRequest.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: 'OPEN', category: 'TECHNOLOGY', mode: 'REMOTE' },
        skip: 10,
        take: 10,
      }),
    );
  });

  it('restricts client listings to the authenticated owner', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'CLIENT',
      status: 'ACTIVE',
    });
    prisma.serviceRequest.findMany.mockResolvedValue([]);
    prisma.serviceRequest.count.mockResolvedValue(0);

    await service.list(clientId, {});

    expect(prisma.serviceRequest.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { clientId },
      }),
    );
  });

  it('allows the owning client to download a private attachment', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'CLIENT',
      status: 'ACTIVE',
    });
    prisma.serviceRequest.findUnique.mockResolvedValue({
      clientId,
      status: 'CANCELLED',
      contracts: [],
    });
    prisma.serviceRequestAttachment.findFirst.mockResolvedValue({
      originalName: 'reference.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 8,
      content: Buffer.from('%PDF-1.4'),
    });

    const result = await service.getAttachment(
      clientId,
      '123e4567-e89b-42d3-a456-426614174099',
      '123e4567-e89b-42d3-a456-426614174098',
    );

    expect(result.originalName).toBe('reference.pdf');
  });

  it('does not allow unrelated providers to download private attachments', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'PROVIDER',
      status: 'ACTIVE',
    });
    prisma.serviceRequest.findUnique.mockResolvedValue({
      clientId,
      status: 'CANCELLED',
      contracts: [],
    });

    await expect(
      service.getAttachment(
        providerId,
        '123e4567-e89b-42d3-a456-426614174099',
        '123e4567-e89b-42d3-a456-426614174098',
      ),
    ).rejects.toThrow('Service request not found.');
    expect(prisma.serviceRequestAttachment.findFirst).not.toHaveBeenCalled();
  });

  it('allows the contracted provider to download request attachments', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'PROVIDER',
      status: 'ACTIVE',
    });
    prisma.serviceRequest.findUnique.mockResolvedValue({
      clientId,
      status: 'CONTRACTED',
      contracts: [{ id: 'active-contract-id' }],
    });
    prisma.serviceRequestAttachment.findFirst.mockResolvedValue({
      originalName: 'reference.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 8,
      content: Buffer.from('%PDF-1.4'),
    });

    const result = await service.getAttachment(
      providerId,
      '123e4567-e89b-42d3-a456-426614174099',
      '123e4567-e89b-42d3-a456-426614174098',
    );

    expect(result.originalName).toBe('reference.pdf');
  });

  it('revokes provider attachment access when its contract is cancelled', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'PROVIDER',
      status: 'ACTIVE',
    });
    prisma.serviceRequest.findUnique.mockResolvedValue({
      clientId,
      status: 'CONTRACTED',
      contracts: [],
    });

    await expect(
      service.getAttachment(
        providerId,
        '123e4567-e89b-42d3-a456-426614174099',
        '123e4567-e89b-42d3-a456-426614174098',
      ),
    ).rejects.toThrow('Service request not found.');
    expect(prisma.serviceRequestAttachment.findFirst).not.toHaveBeenCalled();
  });

  it('expires open requests and their pending proposals when validity ends', async () => {
    const now = new Date('2026-12-08T12:00:00.000Z');
    transaction.$queryRaw.mockResolvedValue([{ id: 'request-id' }]);
    transaction.serviceRequest.updateMany.mockResolvedValue({ count: 1 });

    await service.expireDueRequests(now);

    expect(transaction.serviceRequest.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ['request-id'] }, status: 'OPEN' },
      data: { status: 'EXPIRED' },
    });
    expect(transaction.proposal.updateMany).toHaveBeenCalledWith({
      where: { serviceRequestId: { in: ['request-id'] }, status: 'PENDING' },
      data: { status: 'EXPIRED' },
    });
  });

  it('cancels an owned open request and closes pending proposals', async () => {
    const now = new Date('2026-11-30T12:00:00.000Z');
    transaction.serviceRequest.findUnique.mockResolvedValue({
      id: 'request-id',
      clientId,
      status: 'OPEN',
      expiresAt: new Date('2026-12-07T12:00:00.000Z'),
    });
    transaction.serviceRequest.update.mockResolvedValue({
      status: 'CANCELLED',
    });

    const result = await service.cancel(
      clientId,
      '123e4567-e89b-42d3-a456-426614174099',
      now,
    );

    expect(result.status).toBe('CANCELLED');
    expect(transaction.proposal.updateMany).toHaveBeenCalledWith({
      where: {
        serviceRequestId: '123e4567-e89b-42d3-a456-426614174099',
        status: 'PENDING',
      },
      data: { status: 'CANCELLED' },
    });
  });

  it('rejects unsupported roles from marketplace listings', async () => {
    prisma.user.findUnique.mockResolvedValue({
      role: 'ADMIN',
      status: 'ACTIVE',
    });

    await expect(service.list(clientId, {})).rejects.toThrow(
      'Marketplace access denied.',
    );
  });
});
