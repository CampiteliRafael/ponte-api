import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { NotificationType, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const RETENTION_DAYS = 90;
const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

export interface CreateNotificationInput {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  resourceType: 'SERVICE_REQUEST' | 'PROPOSAL' | 'CONTRACT' | 'OCCURRENCE';
  resourceId: string;
  eventKey: string;
  createdAt?: Date;
}

@Injectable()
export class NotificationService {
  constructor(private readonly prisma: PrismaService) {}

  async createInTransaction(
    transaction: Prisma.TransactionClient,
    input: CreateNotificationInput,
  ) {
    const createdAt = input.createdAt ?? new Date();
    const expiresAt = new Date(
      createdAt.getTime() + RETENTION_DAYS * 24 * 60 * 60_000,
    );

    return transaction.notification.upsert({
      where: { eventKey: input.eventKey },
      create: {
        userId: input.userId,
        type: input.type,
        title: input.title,
        message: input.message,
        resourceType: input.resourceType,
        resourceId: input.resourceId,
        eventKey: input.eventKey,
        createdAt,
        expiresAt,
      },
      update: {},
    });
  }

  async listMine(userId: string, page = 1, pageSize = DEFAULT_PAGE_SIZE) {
    const parsedPage = this.parsePositiveInteger(page, 'page');
    const parsedPageSize = this.parsePositiveInteger(pageSize, 'pageSize');
    if (parsedPageSize > MAX_PAGE_SIZE) {
      throw new BadRequestException(
        'pageSize exceeds the maximum allowed value.',
      );
    }

    const now = new Date();
    const where = { userId, expiresAt: { gt: now } };
    const [items, total, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (parsedPage - 1) * parsedPageSize,
        take: parsedPageSize,
        select: {
          id: true,
          type: true,
          title: true,
          message: true,
          resourceType: true,
          resourceId: true,
          createdAt: true,
          readAt: true,
          expiresAt: true,
        },
      }),
      this.prisma.notification.count({ where }),
      this.unreadCount(userId, now),
    ]);

    const notifications = await Promise.all(
      items.map(async (notification) => ({
        ...notification,
        href: await this.resolveHref(userId, notification),
      })),
    );

    return {
      items: notifications,
      page: parsedPage,
      pageSize: parsedPageSize,
      total,
      totalPages: Math.ceil(total / parsedPageSize),
      unreadCount,
    };
  }

  async unreadCount(userId: string, now = new Date()) {
    return this.prisma.notification.count({
      where: { userId, readAt: null, expiresAt: { gt: now } },
    });
  }

  async markRead(userId: string, notificationId: string) {
    const now = new Date();
    const updated = await this.prisma.notification.updateMany({
      where: {
        id: notificationId,
        userId,
        expiresAt: { gt: now },
        readAt: null,
      },
      data: { readAt: now },
    });
    if (updated.count === 1) {
      return this.prisma.notification.findFirstOrThrow({
        where: { id: notificationId, userId },
        select: { id: true, readAt: true },
      });
    }

    const existing = await this.prisma.notification.findFirst({
      where: { id: notificationId, userId, expiresAt: { gt: now } },
      select: { id: true, readAt: true },
    });
    if (!existing) {
      throw new NotFoundException('Notification not found.');
    }
    return existing;
  }

  async markAllRead(userId: string) {
    const now = new Date();
    const result = await this.prisma.notification.updateMany({
      where: {
        userId,
        readAt: null,
        expiresAt: { gt: now },
      },
      data: { readAt: now },
    });
    return { updatedCount: result.count };
  }

  async deleteExpired(now = new Date()) {
    const result = await this.prisma.notification.deleteMany({
      where: { expiresAt: { lte: now } },
    });
    return { deletedCount: result.count };
  }

  private parsePositiveInteger(value: number, name: string) {
    if (!Number.isSafeInteger(value) || value < 1) {
      throw new BadRequestException(`${name} must be a positive integer.`);
    }
    return value;
  }

  private async resolveHref(
    userId: string,
    notification: {
      type: NotificationType;
      resourceType: string;
      resourceId: string;
    },
  ): Promise<string | null> {
    if (notification.resourceType === 'SERVICE_REQUEST') {
      const request = await this.prisma.serviceRequest.findFirst({
        where: {
          id: notification.resourceId,
          clientId: userId,
        },
        select: { id: true },
      });
      return request ? `/requests/${request.id}` : null;
    }

    if (notification.resourceType === 'PROPOSAL') {
      const proposal = await this.prisma.proposal.findFirst({
        where: { id: notification.resourceId, providerId: userId },
        select: { id: true },
      });
      return proposal ? '/proposals' : null;
    }

    if (notification.resourceType === 'CONTRACT') {
      const contract = await this.prisma.contract.findFirst({
        where: {
          id: notification.resourceId,
          OR: [{ clientId: userId }, { providerId: userId }],
        },
        select: { id: true },
      });
      return contract ? '/contracts' : null;
    }

    if (notification.resourceType === 'OCCURRENCE') {
      const occurrence = await this.prisma.occurrence.findFirst({
        where: {
          id: notification.resourceId,
          OR: [
            { contract: { clientId: userId } },
            { contract: { providerId: userId } },
          ],
        },
        select: { id: true },
      });
      if (occurrence) return `/occurrences/${occurrence.id}`;

      const admin = await this.prisma.user.findFirst({
        where: {
          id: userId,
          status: 'ACTIVE',
          role: { in: ['ADMIN', 'SUPER_ADMIN'] },
        },
        select: { id: true },
      });
      return admin ? `/occurrences/${notification.resourceId}` : null;
    }

    return null;
  }
}
