import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type {
  AccountAdminAuditAction,
  AccountStatus,
  SecurityAlertPriority,
} from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class AccountStatusService {
  constructor(private readonly prisma: PrismaService) {}

  block(
    actorId: string,
    targetUserId: string,
    reason: string,
    now = new Date(),
  ) {
    return this.applyAdministrativeAction(
      actorId,
      targetUserId,
      'ADMIN_BLOCK',
      reason,
      now,
    );
  }

  unblock(
    actorId: string,
    targetUserId: string,
    reason: string,
    now = new Date(),
  ) {
    return this.applyAdministrativeAction(
      actorId,
      targetUserId,
      'ADMIN_UNBLOCK',
      reason,
      now,
    );
  }

  async listSecurityAlerts(
    actorId: string,
    options: {
      limit: number;
      cursor?: string;
      priority?: SecurityAlertPriority;
    },
  ) {
    if (
      !actorId ||
      !Number.isInteger(options.limit) ||
      options.limit < 1 ||
      options.limit > 100 ||
      (options.cursor !== undefined && options.cursor.length === 0) ||
      (options.priority !== undefined &&
        options.priority !== 'STANDARD' &&
        options.priority !== 'HIGH')
    ) {
      throw new TypeError('Valid security alert query options are required.');
    }

    return this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "users" WHERE "id" = ${actorId}::uuid FOR UPDATE
      `;
      const actor = await transaction.user.findUnique({
        where: { id: actorId },
        select: { role: true, status: true },
      });
      if (
        !actor ||
        actor.status !== 'ACTIVE' ||
        (actor.role !== 'ADMIN' && actor.role !== 'SUPER_ADMIN')
      ) {
        throw new ForbiddenException('Administrative access required.');
      }

      const cursorAlert = options.cursor
        ? await transaction.securityAlert.findFirst({
            where: {
              id: options.cursor,
              ...(options.priority ? { priority: options.priority } : {}),
            },
            select: { id: true, triggeredAt: true },
          })
        : null;
      if (options.cursor && !cursorAlert) {
        throw new NotFoundException('Security alert cursor not found.');
      }

      const alerts = await transaction.securityAlert.findMany({
        where: {
          ...(options.priority ? { priority: options.priority } : {}),
          ...(cursorAlert
            ? {
                OR: [
                  { triggeredAt: { lt: cursorAlert.triggeredAt } },
                  {
                    triggeredAt: cursorAlert.triggeredAt,
                    id: { lt: cursorAlert.id },
                  },
                ],
              }
            : {}),
        },
        orderBy: [{ triggeredAt: 'desc' }, { id: 'desc' }],
        take: options.limit + 1,
        select: {
          id: true,
          identifierType: true,
          alertType: true,
          priority: true,
          failedAttemptCount: true,
          windowStartedAt: true,
          windowEndedAt: true,
          triggeredAt: true,
        },
      });
      const hasMore = alerts.length > options.limit;
      const page = hasMore ? alerts.slice(0, options.limit) : alerts;
      return {
        alerts: page,
        nextCursor: hasMore ? (page.at(-1)?.id ?? null) : null,
      };
    });
  }

  private async applyAdministrativeAction(
    actorId: string,
    targetUserId: string,
    action: AccountAdminAuditAction,
    reason: string,
    now: Date,
  ): Promise<{ status: AccountStatus; revokedSessions: number }> {
    if (
      typeof actorId !== 'string' ||
      actorId.length === 0 ||
      typeof targetUserId !== 'string' ||
      targetUserId.length === 0 ||
      typeof reason !== 'string' ||
      reason.trim().length === 0 ||
      reason.trim().length > 1_000
    ) {
      throw new TypeError('A valid actor, target and reason are required.');
    }
    if (actorId === targetUserId) {
      throw new ForbiddenException('Administrative account action denied.');
    }

    return this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT "id"
        FROM "users"
        WHERE "id" IN (${actorId}::uuid, ${targetUserId}::uuid)
        ORDER BY "id"
        FOR UPDATE
      `;

      const actor = await transaction.user.findUnique({
        where: { id: actorId },
        select: { role: true, status: true },
      });
      const target = await transaction.user.findUnique({
        where: { id: targetUserId },
        select: { role: true, status: true },
      });

      if (!actor || !target) throw new NotFoundException('Account not found.');
      if (
        actor.status !== 'ACTIVE' ||
        (actor.role !== 'ADMIN' && actor.role !== 'SUPER_ADMIN') ||
        (target.role !== 'CLIENT' && target.role !== 'PROVIDER')
      ) {
        throw new ForbiddenException('Administrative account action denied.');
      }

      const nextStatus: AccountStatus =
        action === 'ADMIN_BLOCK' ? 'ADMIN_BLOCKED' : 'ACTIVE';
      const expectedStatus: AccountStatus =
        action === 'ADMIN_BLOCK' ? 'ACTIVE' : 'ADMIN_BLOCKED';
      if (target.status !== expectedStatus) {
        throw new ConflictException(
          'Account status transition is not allowed.',
        );
      }

      await transaction.user.update({
        where: { id: targetUserId },
        data: { status: nextStatus },
      });

      const revokedSessions =
        action === 'ADMIN_BLOCK'
          ? (
              await transaction.session.updateMany({
                where: { userId: targetUserId, revokedAt: null },
                data: { revokedAt: now, revocationReason: 'ADMIN_BLOCK' },
              })
            ).count
          : 0;

      if (revokedSessions > 0) {
        await transaction.sessionAuditEvent.create({
          data: {
            userId: targetUserId,
            action: 'SESSION_REVOKED',
            revocationReason: 'ADMIN_BLOCK',
            affectedSessionCount: revokedSessions,
            occurredAt: now,
          },
        });
      }

      await transaction.accountAdminAudit.create({
        data: {
          actorId,
          targetUserId,
          action,
          reason: reason.trim(),
          createdAt: now,
        },
      });

      return { status: nextStatus, revokedSessions };
    });
  }
}
