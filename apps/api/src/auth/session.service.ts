import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import type { SessionRevocationReason } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const IDLE_TIMEOUT_MS = 30 * 60_000;
const ABSOLUTE_TIMEOUT_MS = 24 * 60 * 60_000;

function hashSecret(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

export interface CreatedSession {
  sessionId: string;
  cookieValue: string;
  csrfToken: string;
  idleExpiresAt: Date;
  absoluteExpiresAt: Date;
}

@Injectable()
export class SessionService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, now = new Date()): Promise<CreatedSession> {
    if (typeof userId !== 'string' || userId.length === 0) {
      throw new TypeError('A valid user identifier is required.');
    }

    const cookieValue = randomBytes(32).toString('base64url');
    const csrfToken = randomBytes(32).toString('base64url');
    const absoluteExpiresAt = new Date(now.getTime() + ABSOLUTE_TIMEOUT_MS);
    const idleExpiresAt = new Date(
      Math.min(now.getTime() + IDLE_TIMEOUT_MS, absoluteExpiresAt.getTime()),
    );

    const session = await this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "users" WHERE "id" = ${userId}::uuid FOR UPDATE
      `;
      const user = await transaction.user.findUnique({
        where: { id: userId },
        select: { status: true },
      });
      if (!user || user.status !== 'ACTIVE') {
        throw new UnauthorizedException('Authentication required.');
      }
      const created = await transaction.session.create({
        data: {
          userId,
          tokenHash: hashSecret(cookieValue),
          csrfTokenHash: hashSecret(csrfToken),
          lastSeenAt: now,
          idleExpiresAt,
          absoluteExpiresAt,
        },
        select: { id: true },
      });
      await transaction.sessionAuditEvent.create({
        data: {
          userId,
          action: 'SESSION_CREATED',
          affectedSessionCount: 1,
          occurredAt: now,
        },
      });
      return created;
    });

    return {
      sessionId: session.id,
      cookieValue,
      csrfToken,
      idleExpiresAt,
      absoluteExpiresAt,
    };
  }

  async validateAndTouch(
    cookieValue: string,
    now = new Date(),
    allowPasswordChange = false,
  ) {
    if (typeof cookieValue !== 'string' || cookieValue.length === 0) {
      return null;
    }

    const tokenHash = hashSecret(cookieValue);
    return this.prisma.$transaction(async (transaction) => {
      const current = await transaction.session.findUnique({
        where: { tokenHash },
        select: {
          id: true,
          userId: true,
          absoluteExpiresAt: true,
          idleExpiresAt: true,
          revokedAt: true,
        },
      });

      if (!current || current.revokedAt) return null;
      await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "users" WHERE "id" = ${current.userId}::uuid FOR UPDATE
      `;
      const user = await transaction.user.findUnique({
        where: { id: current.userId },
        select: { status: true, passwordChangeRequired: true },
      });
      if (!user || user.status !== 'ACTIVE') {
        const reason =
          user?.status === 'ADMIN_BLOCKED'
            ? 'ADMIN_BLOCK'
            : 'ACCOUNT_DEACTIVATED';
        const revoked = await transaction.session.updateMany({
          where: { userId: current.userId, revokedAt: null },
          data: { revokedAt: now, revocationReason: reason },
        });
        if (revoked.count > 0) {
          await transaction.sessionAuditEvent.create({
            data: {
              userId: current.userId,
              action: 'SESSION_REVOKED',
              revocationReason: reason,
              affectedSessionCount: revoked.count,
              occurredAt: now,
            },
          });
        }
        return null;
      }
      if (current.idleExpiresAt <= now || current.absoluteExpiresAt <= now) {
        const expired = await transaction.session.updateMany({
          where: { id: current.id, revokedAt: null },
          data: {
            revokedAt: now,
            revocationReason: 'SESSION_EXPIRED',
          },
        });
        if (expired.count === 1) {
          await transaction.sessionAuditEvent.create({
            data: {
              userId: current.userId,
              action: 'SESSION_EXPIRED',
              revocationReason: 'SESSION_EXPIRED',
              occurredAt: now,
            },
          });
        }
        return null;
      }
      if (user.passwordChangeRequired && !allowPasswordChange) return null;

      const idleExpiresAt = new Date(
        Math.min(
          now.getTime() + IDLE_TIMEOUT_MS,
          current.absoluteExpiresAt.getTime(),
        ),
      );
      const update = await transaction.session.updateMany({
        where: {
          id: current.id,
          revokedAt: null,
          idleExpiresAt: { gt: now },
          absoluteExpiresAt: { gt: now },
        },
        data: { lastSeenAt: now, idleExpiresAt },
      });
      if (update.count !== 1) return null;
      await transaction.sessionAuditEvent.create({
        data: {
          userId: current.userId,
          action: 'SESSION_RENEWED',
          occurredAt: now,
        },
      });

      return transaction.session.findFirst({
        where: {
          id: current.id,
          revokedAt: null,
          idleExpiresAt: { gt: now },
          absoluteExpiresAt: { gt: now },
        },
      });
    });
  }

  async rotateCsrfToken(sessionId: string, now = new Date()): Promise<string> {
    const csrfToken = randomBytes(32).toString('base64url');
    const result = await this.prisma.session.updateMany({
      where: {
        id: sessionId,
        revokedAt: null,
        idleExpiresAt: { gt: now },
        absoluteExpiresAt: { gt: now },
      },
      data: { csrfTokenHash: hashSecret(csrfToken) },
    });
    if (result.count !== 1) {
      throw new UnauthorizedException('Authentication required.');
    }
    return csrfToken;
  }

  async verifyCsrfToken(
    sessionId: string,
    csrfToken: string,
    now = new Date(),
  ): Promise<boolean> {
    if (
      typeof sessionId !== 'string' ||
      sessionId.length === 0 ||
      typeof csrfToken !== 'string' ||
      csrfToken.length === 0
    ) {
      return false;
    }

    const session = await this.prisma.session.findFirst({
      where: {
        id: sessionId,
        revokedAt: null,
        idleExpiresAt: { gt: now },
        absoluteExpiresAt: { gt: now },
      },
      select: { csrfTokenHash: true },
    });
    if (!session) return false;

    const expected = Buffer.from(session.csrfTokenHash, 'hex');
    const actual = Buffer.from(hashSecret(csrfToken), 'hex');
    return (
      expected.length === actual.length && timingSafeEqual(expected, actual)
    );
  }

  async logout(sessionId: string, now = new Date()): Promise<boolean> {
    return this.prisma.$transaction(async (transaction) => {
      const current = await transaction.session.findFirst({
        where: { id: sessionId, revokedAt: null },
        select: { userId: true },
      });
      if (!current) return false;
      const result = await transaction.session.updateMany({
        where: { id: sessionId, revokedAt: null },
        data: { revokedAt: now, revocationReason: 'LOGOUT' },
      });
      if (result.count === 1) {
        await transaction.sessionAuditEvent.create({
          data: {
            userId: current.userId,
            action: 'SESSION_LOGGED_OUT',
            revocationReason: 'LOGOUT',
            occurredAt: now,
          },
        });
      }
      return result.count === 1;
    });
  }

  async revokeAll(
    userId: string,
    reason: Exclude<
      SessionRevocationReason,
      'LOGOUT' | 'OTHER_SESSIONS_CLOSED' | 'SESSION_EXPIRED'
    >,
    now = new Date(),
  ): Promise<number> {
    return this.prisma.$transaction(async (transaction) => {
      const result = await transaction.session.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now, revocationReason: reason },
      });
      if (result.count > 0) {
        await transaction.sessionAuditEvent.create({
          data: {
            userId,
            action: 'SESSION_REVOKED',
            revocationReason: reason,
            affectedSessionCount: result.count,
            occurredAt: now,
          },
        });
      }
      return result.count;
    });
  }

  async closeOtherSessions(
    userId: string,
    currentSessionId: string,
    now = new Date(),
  ): Promise<number> {
    return this.prisma.$transaction(async (transaction) => {
      const current = await transaction.session.findFirst({
        where: {
          id: currentSessionId,
          userId,
          revokedAt: null,
          idleExpiresAt: { gt: now },
          absoluteExpiresAt: { gt: now },
        },
        select: { id: true },
      });
      if (!current) return 0;

      const result = await transaction.session.updateMany({
        where: {
          userId,
          id: { not: current.id },
          revokedAt: null,
        },
        data: {
          revokedAt: now,
          revocationReason: 'OTHER_SESSIONS_CLOSED',
        },
      });
      if (result.count > 0) {
        await transaction.sessionAuditEvent.create({
          data: {
            userId,
            action: 'OTHER_SESSIONS_CLOSED',
            revocationReason: 'OTHER_SESSIONS_CLOSED',
            affectedSessionCount: result.count,
            occurredAt: now,
          },
        });
      }
      return result.count;
    });
  }
}
