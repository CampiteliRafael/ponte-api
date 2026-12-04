import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationService } from './notification.service.js';

const userId = '123e4567-e89b-42d3-a456-426614174000';
const notificationId = '123e4567-e89b-42d3-a456-426614174001';
const resourceId = '123e4567-e89b-42d3-a456-426614174002';
const now = new Date('2026-11-30T12:00:00.000Z');

describe('NotificationService', () => {
  let prisma: {
    notification: {
      findMany: ReturnType<typeof vi.fn>;
      count: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
      findFirstOrThrow: ReturnType<typeof vi.fn>;
      deleteMany: ReturnType<typeof vi.fn>;
    };
    serviceRequest: { findFirst: ReturnType<typeof vi.fn> };
    proposal: { findFirst: ReturnType<typeof vi.fn> };
    contract: { findFirst: ReturnType<typeof vi.fn> };
  };
  let service: NotificationService;

  beforeEach(() => {
    prisma = {
      notification: {
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0),
        updateMany: vi.fn().mockResolvedValue({ count: 0 }),
        findFirst: vi.fn(),
        findFirstOrThrow: vi.fn(),
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
      },
      serviceRequest: { findFirst: vi.fn().mockResolvedValue(null) },
      proposal: { findFirst: vi.fn().mockResolvedValue(null) },
      contract: { findFirst: vi.fn().mockResolvedValue(null) },
    };
    service = new NotificationService(prisma as never);
  });

  it('lists only the recipient notifications and resolves authorized destinations', async () => {
    prisma.notification.findMany.mockResolvedValue([
      {
        id: notificationId,
        type: 'PROPOSAL_RECEIVED',
        resourceType: 'SERVICE_REQUEST',
        resourceId,
        createdAt: now,
        readAt: null,
      },
    ]);
    prisma.notification.count.mockResolvedValueOnce(1).mockResolvedValueOnce(1);
    prisma.serviceRequest.findFirst.mockResolvedValue({ id: resourceId });

    const result = await service.listMine(userId, 2, 10);

    expect(prisma.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId, expiresAt: { gt: expect.any(Date) } },
        skip: 10,
        take: 10,
      }),
    );
    expect(result.items[0]?.href).toBe(`/requests/${resourceId}`);
    expect(result.unreadCount).toBe(1);
  });

  it('does not expose a contextual link when the recipient cannot access the resource', async () => {
    prisma.notification.findMany.mockResolvedValue([
      {
        id: notificationId,
        type: 'PROPOSAL_RECEIVED',
        resourceType: 'SERVICE_REQUEST',
        resourceId,
        createdAt: now,
        readAt: null,
      },
    ]);

    const result = await service.listMine(userId);
    expect(result.items[0]?.href).toBeNull();
    expect(prisma.serviceRequest.findFirst).toHaveBeenCalledWith({
      where: { id: resourceId, clientId: userId },
      select: { id: true },
    });
  });

  it('marks only an unread notification belonging to the authenticated user', async () => {
    prisma.notification.updateMany.mockResolvedValue({ count: 1 });
    prisma.notification.findFirstOrThrow.mockResolvedValue({
      id: notificationId,
      userId,
      readAt: now,
    });

    await service.markRead(userId, notificationId);

    expect(prisma.notification.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: notificationId, userId }),
        data: { readAt: expect.any(Date) },
      }),
    );
  });

  it('returns not found instead of exposing another user notification', async () => {
    prisma.notification.findFirst.mockResolvedValue(null);
    await expect(service.markRead(userId, notificationId)).rejects.toThrow(
      'Notification not found.',
    );
  });

  it('marks all and deletes expired notifications only for their own lifecycle', async () => {
    prisma.notification.updateMany.mockResolvedValue({ count: 3 });
    await expect(service.markAllRead(userId)).resolves.toEqual({
      updatedCount: 3,
    });

    await service.deleteExpired(now);
    expect(prisma.notification.deleteMany).toHaveBeenCalledWith({
      where: { expiresAt: { lte: now } },
    });
  });

  it('creates an idempotent notification with a 90-day expiration', async () => {
    const transaction = {
      notification: {
        upsert: vi.fn().mockResolvedValue({ id: notificationId }),
      },
    };
    const result = await service.createInTransaction(transaction as never, {
      userId,
      type: 'PROPOSAL_RECEIVED',
      title: 'Nova proposta recebida',
      message: 'Uma proposta chegou.',
      resourceType: 'SERVICE_REQUEST',
      resourceId,
      eventKey: `proposal-received:${resourceId}:${userId}`,
      createdAt: now,
    });

    expect(result).toEqual({ id: notificationId });
    expect(transaction.notification.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { eventKey: `proposal-received:${resourceId}:${userId}` },
        create: expect.objectContaining({
          userId,
          expiresAt: new Date(now.getTime() + 90 * 24 * 60 * 60_000),
        }),
        update: {},
      }),
    );
  });
});
