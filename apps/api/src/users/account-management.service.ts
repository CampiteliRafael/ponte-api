import { createHash, randomBytes } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  type AccountBlockReviewDecision,
} from '../generated/prisma/client.js';
import { PasswordHasherService } from '../auth/password-hasher.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { normalizeEmailAddress } from './email-address.js';

const ACTIVE_OCCURRENCE_STATUSES = [
  'OPEN',
  'UNDER_REVIEW',
  'DECISION_ISSUED',
  'REVIEW_PENDING',
] as const;

@Injectable()
export class AccountManagementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwordHasher: PasswordHasherService,
  ) {}

  async listAdministrators(actorId: string, search?: string) {
    if (
      search !== undefined &&
      (search.trim().length === 0 || search.length > 100)
    ) {
      throw new BadRequestException('Search must contain 1 to 100 characters.');
    }

    await this.requireSuperAdmin(actorId);
    const term = search?.trim();
    return this.prisma.user.findMany({
      where: {
        role: 'ADMIN',
        ...(term
          ? {
              OR: [
                { fullName: { contains: term, mode: 'insensitive' } },
                { email: { contains: term, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 100,
      select: {
        id: true,
        fullName: true,
        email: true,
        status: true,
        passwordChangeRequired: true,
        createdAt: true,
      },
    });
  }

  async searchUsers(
    actorId: string,
    options: { search?: string; role?: string },
  ) {
    const term = options.search?.trim();
    if (
      (options.search !== undefined &&
        (!term || options.search.length > 100)) ||
      (options.role !== undefined &&
        options.role !== 'CLIENT' &&
        options.role !== 'PROVIDER')
    ) {
      throw new BadRequestException('Invalid user search filters.');
    }

    await this.requireAdministrator(actorId);
    return this.prisma.user.findMany({
      where: {
        role:
          options.role === 'CLIENT' || options.role === 'PROVIDER'
            ? options.role
            : { in: ['CLIENT', 'PROVIDER'] },
        ...(term
          ? {
              OR: [
                { fullName: { contains: term, mode: 'insensitive' } },
                { email: { contains: term, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 100,
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        status: true,
        createdAt: true,
        clientProfile: { select: { id: true } },
        providerProfile: {
          select: {
            professionalName: true,
            city: true,
            state: true,
            isActive: true,
          },
        },
      },
    });
  }

  async listAdministrativeAudits(actorId: string, targetUserId?: string) {
    if (
      targetUserId !== undefined &&
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        targetUserId,
      )
    ) {
      throw new BadRequestException('Invalid account identifier.');
    }
    await this.requireAdministrator(actorId);
    return this.prisma.accountAdminAudit.findMany({
      where: targetUserId ? { targetUserId } : undefined,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 100,
      select: {
        id: true,
        action: true,
        reason: true,
        createdAt: true,
        actor: { select: { id: true, fullName: true } },
        target: { select: { id: true, fullName: true, email: true } },
      },
    });
  }

  async createAdministrator(
    actorId: string,
    input: { fullName?: unknown; email?: unknown; reason?: unknown },
  ) {
    const fullName =
      typeof input?.fullName === 'string' ? input.fullName.trim() : '';
    const rawEmail = typeof input?.email === 'string' ? input.email : '';
    const reason = typeof input?.reason === 'string' ? input.reason.trim() : '';
    if (fullName.length < 2 || fullName.length > 200) {
      throw new BadRequestException('Name must contain 2 to 200 characters.');
    }
    if (rawEmail.trim().length > 320) {
      throw new BadRequestException('A valid email address is required.');
    }
    if (reason.length === 0 || reason.length > 1_000) {
      throw new BadRequestException(
        'A reason of up to 1000 characters is required.',
      );
    }

    let email: ReturnType<typeof normalizeEmailAddress>;
    try {
      email = normalizeEmailAddress(rawEmail);
    } catch {
      throw new BadRequestException('A valid email address is required.');
    }
    await this.requireSuperAdmin(actorId);

    const temporaryPassword = randomBytes(24).toString('base64url');
    const passwordHash = await this.passwordHasher.hash(temporaryPassword);
    const now = new Date();
    try {
      const user = await this.prisma.$transaction(async (transaction) => {
        await this.lockSuperAdmin(transaction, actorId);
        const created = await transaction.user.create({
          data: {
            fullName,
            email: email.email,
            emailNormalized: email.emailNormalized,
            passwordHash,
            role: 'ADMIN',
            status: 'ACTIVE',
            passwordChangeRequired: true,
          },
          select: {
            id: true,
            fullName: true,
            email: true,
            role: true,
            status: true,
            passwordChangeRequired: true,
            createdAt: true,
          },
        });
        await transaction.accountAdminAudit.create({
          data: {
            actorId,
            targetUserId: created.id,
            action: 'ADMIN_CREATE',
            reason,
            createdAt: now,
          },
        });
        return created;
      });
      return { user, temporaryPassword };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('An account already uses this email.');
      }
      throw error;
    }
  }

  async updateAdministrator(
    actorId: string,
    targetUserId: string,
    input: { fullName?: unknown; email?: unknown; reason?: unknown },
  ) {
    const fullName =
      typeof input?.fullName === 'string' ? input.fullName.trim() : '';
    const rawEmail = typeof input?.email === 'string' ? input.email : '';
    const reason = typeof input?.reason === 'string' ? input.reason.trim() : '';
    if (fullName.length < 2 || fullName.length > 200) {
      throw new BadRequestException('Name must contain 2 to 200 characters.');
    }
    if (rawEmail.trim().length > 320) {
      throw new BadRequestException('A valid email address is required.');
    }
    if (reason.length === 0 || reason.length > 1_000) {
      throw new BadRequestException(
        'A reason of up to 1000 characters is required.',
      );
    }

    let email: ReturnType<typeof normalizeEmailAddress>;
    try {
      email = normalizeEmailAddress(rawEmail);
    } catch {
      throw new BadRequestException('A valid email address is required.');
    }

    try {
      return await this.prisma.$transaction(async (transaction) => {
        await transaction.$queryRaw<Array<{ id: string }>>`
          SELECT "id" FROM "users"
          WHERE "id" IN (${actorId}::uuid, ${targetUserId}::uuid)
          ORDER BY "id"
          FOR UPDATE
        `;
        const [actor, target] = await Promise.all([
          transaction.user.findUnique({
            where: { id: actorId },
            select: { role: true, status: true },
          }),
          transaction.user.findUnique({
            where: { id: targetUserId },
            select: { role: true, status: true, emailNormalized: true },
          }),
        ]);
        if (!actor || !target) {
          throw new NotFoundException('Account not found.');
        }
        if (actor.role !== 'SUPER_ADMIN' || actor.status !== 'ACTIVE') {
          throw new ForbiddenException('Super administrator access required.');
        }
        if (target.role !== 'ADMIN') {
          throw new ForbiddenException(
            'Only administrator accounts can be managed here.',
          );
        }

        const emailChanged = target.emailNormalized !== email.emailNormalized;
        const updated = await transaction.user.update({
          where: { id: targetUserId },
          data: {
            fullName,
            email: email.email,
            emailNormalized: email.emailNormalized,
            ...(emailChanged ? { emailVerifiedAt: null } : {}),
          },
          select: {
            id: true,
            fullName: true,
            email: true,
            status: true,
            passwordChangeRequired: true,
          },
        });
        const now = new Date();
        const revokedSessions = emailChanged
          ? (
              await transaction.session.updateMany({
                where: { userId: targetUserId, revokedAt: null },
                data: { revokedAt: now, revocationReason: 'EMAIL_CHANGED' },
              })
            ).count
          : 0;
        if (revokedSessions > 0) {
          await transaction.sessionAuditEvent.create({
            data: {
              userId: targetUserId,
              action: 'SESSION_REVOKED',
              revocationReason: 'EMAIL_CHANGED',
              affectedSessionCount: revokedSessions,
              occurredAt: now,
            },
          });
        }
        await transaction.accountAdminAudit.create({
          data: {
            actorId,
            targetUserId,
            action: 'ADMIN_UPDATE',
            reason,
            createdAt: now,
          },
        });
        return { user: updated, revokedSessions };
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('An account already uses this email.');
      }
      throw error;
    }
  }

  async deactivateAdministrator(
    actorId: string,
    targetUserId: string,
    reason: string,
  ) {
    return this.setAdministratorStatus(
      actorId,
      targetUserId,
      reason,
      'DEACTIVATED',
      'ADMIN_DEACTIVATE',
    );
  }

  async reactivateAdministrator(
    actorId: string,
    targetUserId: string,
    reason: string,
  ) {
    return this.setAdministratorStatus(
      actorId,
      targetUserId,
      reason,
      'ACTIVE',
      'ADMIN_REACTIVATE',
    );
  }

  async requestBlockReview(userId: string, requestReason: unknown) {
    if (
      typeof userId !== 'string' ||
      userId.length === 0 ||
      typeof requestReason !== 'string' ||
      requestReason.trim().length === 0 ||
      requestReason.trim().length > 1_000
    ) {
      throw new BadRequestException('A valid account and reason are required.');
    }

    const now = new Date();
    const reviewToken = randomBytes(32).toString('base64url');
    const reviewTokenHash = createHash('sha256')
      .update(reviewToken, 'utf8')
      .digest('hex');
    return this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "users" WHERE "id" = ${userId}::uuid FOR UPDATE
      `;
      const current = await transaction.user.findUnique({
        where: { id: userId },
        select: { role: true, status: true },
      });
      if (
        !current ||
        (current.role !== 'CLIENT' && current.role !== 'PROVIDER') ||
        current.status !== 'ADMIN_BLOCKED'
      ) {
        return { submitted: true };
      }

      const pending = await transaction.accountBlockReview.findFirst({
        where: { userId, decision: null },
        select: { id: true },
      });
      if (pending) return { submitted: true };
      const recentRequests = await transaction.accountBlockReview.count({
        where: {
          userId,
          requestedAt: { gte: new Date(now.getTime() - 24 * 60 * 60_000) },
        },
      });
      if (recentRequests >= 3) return { submitted: true };

      await transaction.accountBlockReview.create({
        data: {
          userId,
          requestReason: requestReason.trim(),
          reviewTokenHash,
          requestedAt: now,
        },
      });
      await transaction.accountAdminAudit.create({
        data: {
          actorId: userId,
          targetUserId: userId,
          action: 'ADMIN_BLOCK_REVIEW_REQUEST',
          reason: requestReason.trim(),
        },
      });
      return { submitted: true, reviewToken };
    });
  }

  async getBlockReviewStatus(token: unknown) {
    if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
      throw new NotFoundException('Review request not found.');
    }
    const reviewTokenHash = createHash('sha256')
      .update(token, 'utf8')
      .digest('hex');
    const review = await this.prisma.accountBlockReview.findUnique({
      where: { reviewTokenHash },
      select: {
        requestedAt: true,
        decision: true,
        decisionReason: true,
        reviewedAt: true,
      },
    });
    if (!review) throw new NotFoundException('Review request not found.');
    return review;
  }

  async listBlockReviews(actorId: string) {
    await this.requireAdministrator(actorId);
    return this.prisma.accountBlockReview.findMany({
      where: { decision: null },
      orderBy: [{ requestedAt: 'asc' }, { id: 'asc' }],
      take: 100,
      select: {
        id: true,
        requestReason: true,
        requestedAt: true,
        user: {
          select: { id: true, fullName: true, email: true, role: true },
        },
      },
    });
  }

  async decideBlockReview(
    actorId: string,
    reviewId: string,
    decision: AccountBlockReviewDecision,
    reason: string,
  ) {
    if (
      !['MAINTAIN_BLOCK', 'MODIFY_BLOCK', 'REVOKE_BLOCK'].includes(decision) ||
      !reason.trim() ||
      reason.trim().length > 950
    ) {
      throw new BadRequestException(
        'A valid decision and reason are required.',
      );
    }
    await this.requireAdministrator(actorId);
    const reviewTarget = await this.prisma.accountBlockReview.findUnique({
      where: { id: reviewId },
      select: { userId: true },
    });
    if (!reviewTarget) throw new NotFoundException('Review request not found.');

    return this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "users"
        WHERE "id" IN (${actorId}::uuid, ${reviewTarget.userId}::uuid)
        ORDER BY "id"
        FOR UPDATE
      `;
      await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "account_block_reviews"
        WHERE "id" = ${reviewId}::uuid
        FOR UPDATE
      `;
      const [actor, target, review] = await Promise.all([
        transaction.user.findUnique({
          where: { id: actorId },
          select: { role: true, status: true },
        }),
        transaction.user.findUnique({
          where: { id: reviewTarget.userId },
          select: { status: true },
        }),
        transaction.accountBlockReview.findUnique({
          where: { id: reviewId },
          select: { id: true, userId: true, decision: true },
        }),
      ]);
      if (!actor || !target || !review) {
        throw new NotFoundException('Review request not found.');
      }
      if (
        actor.status !== 'ACTIVE' ||
        (actor.role !== 'ADMIN' && actor.role !== 'SUPER_ADMIN')
      ) {
        throw new ForbiddenException('Administrative access required.');
      }
      if (review.decision !== null) {
        throw new ConflictException('This review request is already resolved.');
      }
      if (decision !== 'REVOKE_BLOCK' && target.status !== 'ADMIN_BLOCKED') {
        throw new ConflictException(
          'The account is no longer blocked; only revocation can resolve this request.',
        );
      }

      const originalBlock = await transaction.accountAdminAudit.findFirst({
        where: { targetUserId: review.userId, action: 'ADMIN_BLOCK' },
        orderBy: { createdAt: 'desc' },
        select: { actorId: true },
      });
      if (originalBlock?.actorId === actorId) {
        const otherAdministrators = await transaction.user.count({
          where: {
            id: { not: actorId },
            role: { in: ['ADMIN', 'SUPER_ADMIN'] },
            status: 'ACTIVE',
          },
        });
        if (otherAdministrators > 0) {
          throw new ConflictException(
            'Another active administrator must review this block.',
          );
        }
      }

      const now = new Date();
      await transaction.accountBlockReview.update({
        where: { id: reviewId },
        data: {
          decision,
          decisionReason: reason.trim(),
          reviewedById: actorId,
          reviewedAt: now,
        },
      });
      if (decision === 'REVOKE_BLOCK') {
        await transaction.user.update({
          where: { id: review.userId },
          data: { status: 'ACTIVE' },
        });
      }
      await transaction.accountAdminAudit.create({
        data: {
          actorId,
          targetUserId: review.userId,
          action: 'ADMIN_BLOCK_REVIEW_DECISION',
          reason: `${decision}: ${reason.trim()}`,
          createdAt: now,
        },
      });
      return {
        decision,
        status: decision === 'REVOKE_BLOCK' ? 'ACTIVE' : target.status,
      };
    });
  }

  private async setAdministratorStatus(
    actorId: string,
    targetUserId: string,
    reason: string,
    nextStatus: 'ACTIVE' | 'DEACTIVATED',
    action: 'ADMIN_DEACTIVATE' | 'ADMIN_REACTIVATE',
  ) {
    if (!reason.trim() || reason.trim().length > 1_000) {
      throw new BadRequestException(
        'A reason of up to 1000 characters is required.',
      );
    }
    if (actorId === targetUserId) {
      throw new ForbiddenException('Administrative account action denied.');
    }

    return this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "users"
        WHERE "id" IN (${actorId}::uuid, ${targetUserId}::uuid)
        ORDER BY "id"
        FOR UPDATE
      `;
      const [actor, target] = await Promise.all([
        transaction.user.findUnique({
          where: { id: actorId },
          select: { role: true, status: true },
        }),
        transaction.user.findUnique({
          where: { id: targetUserId },
          select: { role: true, status: true },
        }),
      ]);
      if (!actor || !target) throw new NotFoundException('Account not found.');
      if (actor.role !== 'SUPER_ADMIN' || actor.status !== 'ACTIVE') {
        throw new ForbiddenException('Super administrator access required.');
      }
      if (target.role !== 'ADMIN') {
        throw new ForbiddenException(
          'Only administrator accounts can be managed here.',
        );
      }
      const expectedStatus =
        nextStatus === 'DEACTIVATED' ? 'ACTIVE' : 'DEACTIVATED';
      if (target.status !== expectedStatus) {
        throw new ConflictException(
          'Administrator status transition is not allowed.',
        );
      }

      if (nextStatus === 'DEACTIVATED') {
        const assignedCount = await transaction.occurrence.count({
          where: {
            assignedAdminId: targetUserId,
            status: { in: [...ACTIVE_OCCURRENCE_STATUSES] },
          },
        });
        if (assignedCount > 0) {
          throw new ConflictException(
            "Reassign this administrator's open occurrences before deactivation.",
          );
        }
      }

      await transaction.user.update({
        where: { id: targetUserId },
        data: { status: nextStatus },
      });
      const now = new Date();
      const revokedSessions =
        nextStatus === 'DEACTIVATED'
          ? (
              await transaction.session.updateMany({
                where: { userId: targetUserId, revokedAt: null },
                data: {
                  revokedAt: now,
                  revocationReason: 'ACCOUNT_DEACTIVATED',
                },
              })
            ).count
          : 0;
      if (revokedSessions > 0) {
        await transaction.sessionAuditEvent.create({
          data: {
            userId: targetUserId,
            action: 'SESSION_REVOKED',
            revocationReason: 'ACCOUNT_DEACTIVATED',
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

  private async requireSuperAdmin(actorId: string): Promise<void> {
    const actor = await this.prisma.user.findUnique({
      where: { id: actorId },
      select: { role: true, status: true },
    });
    if (!actor || actor.role !== 'SUPER_ADMIN' || actor.status !== 'ACTIVE') {
      throw new ForbiddenException('Super administrator access required.');
    }
  }

  private async requireAdministrator(actorId: string): Promise<void> {
    const actor = await this.prisma.user.findUnique({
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
  }

  private async lockSuperAdmin(
    transaction: Prisma.TransactionClient,
    actorId: string,
  ): Promise<void> {
    await transaction.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "users" WHERE "id" = ${actorId}::uuid FOR UPDATE
    `;
    const actor = await transaction.user.findUnique({
      where: { id: actorId },
      select: { role: true, status: true },
    });
    if (!actor || actor.role !== 'SUPER_ADMIN' || actor.status !== 'ACTIVE') {
      throw new ForbiddenException('Super administrator access required.');
    }
  }
}
