import { ConflictException, ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AccountManagementService } from './account-management.service.js';

function createService() {
  const actor = { role: 'SUPER_ADMIN', status: 'ACTIVE' };
  const createdAdmin = {
    id: 'new-admin-id',
    fullName: 'New Administrator',
    email: 'new-admin@example.test',
    role: 'ADMIN',
    status: 'ACTIVE',
    passwordChangeRequired: true,
    createdAt: new Date('2026-12-03T00:00:00Z'),
  };
  const transaction = {
    $queryRaw: vi.fn(async () => []),
    user: {
      findUnique: vi.fn(async () => actor),
      create: vi.fn(async () => createdAdmin),
      count: vi.fn(async () => 0),
      update: vi.fn(async () => ({ status: 'ACTIVE' })),
    },
    accountAdminAudit: {
      create: vi.fn(async () => ({})),
      findFirst: vi.fn(async () => null),
    },
    accountBlockReview: {
      findFirst: vi.fn(async () => null),
      count: vi.fn(async () => 0),
      create: vi.fn(async () => ({})),
      update: vi.fn(async () => ({})),
      findUnique: vi.fn(async () => ({
        id: 'review-id',
        userId: 'blocked-user-id',
        decision: null,
      })),
    },
    occurrence: { count: vi.fn(async () => 0) },
    session: { updateMany: vi.fn(async () => ({ count: 0 })) },
    sessionAuditEvent: { create: vi.fn(async () => ({})) },
  };
  const prisma = {
    user: {
      findUnique: vi.fn(async () => actor),
      findMany: vi.fn(async () => []),
      update: vi.fn(async () => ({ status: 'ACTIVE' })),
    },
    accountBlockReview: {
      findUnique: vi.fn(async () => ({ userId: 'blocked-user-id' })),
      findMany: vi.fn(async () => []),
    },
    $transaction: vi.fn(
      async <T>(callback: (tx: typeof transaction) => Promise<T>) =>
        callback(transaction),
    ),
  };
  const passwordHasher = { hash: vi.fn(async () => 'password-hash') };
  return {
    service: new AccountManagementService(
      prisma as never,
      passwordHasher as never,
    ),
    actor,
    createdAdmin,
    prisma,
    transaction,
    passwordHasher,
  };
}

describe('AccountManagementService', () => {
  it('provisions only ADMIN accounts with a one-time temporary password', async () => {
    const deps = createService();
    const result = await deps.service.createAdministrator('root-id', {
      fullName: 'New Administrator',
      email: ' NEW-ADMIN@example.test ',
      reason: 'Approved staffing request',
    });

    expect(result.user).toEqual(deps.createdAdmin);
    expect(result.temporaryPassword).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(deps.passwordHasher.hash).toHaveBeenCalledWith(
      result.temporaryPassword,
    );
    expect(deps.transaction.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          emailNormalized: 'new-admin@example.test',
          role: 'ADMIN',
          passwordChangeRequired: true,
        }),
      }),
    );
    expect(deps.transaction.accountAdminAudit.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'ADMIN_CREATE' }),
      }),
    );
  });

  it('does not provision an administrator from a non-super-admin account', async () => {
    const deps = createService();
    deps.prisma.user.findUnique.mockResolvedValueOnce({
      role: 'ADMIN',
      status: 'ACTIVE',
    } as never);

    await expect(
      deps.service.createAdministrator('admin-id', {
        fullName: 'New Administrator',
        email: 'new-admin@example.test',
        reason: 'Approved staffing request',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(deps.passwordHasher.hash).not.toHaveBeenCalled();
    expect(deps.transaction.user.create).not.toHaveBeenCalled();
  });

  it('updates administrator identity with audit and revokes sessions on email change', async () => {
    const deps = createService();
    deps.transaction.user.findUnique
      .mockResolvedValueOnce({ role: 'SUPER_ADMIN', status: 'ACTIVE' } as never)
      .mockResolvedValueOnce({
        role: 'ADMIN',
        status: 'ACTIVE',
        emailNormalized: 'old@example.test',
      } as never);

    await deps.service.updateAdministrator('root-id', 'admin-id', {
      fullName: 'Updated Administrator',
      email: 'new@example.test',
      reason: 'Corrected account details',
    });

    expect(deps.transaction.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'admin-id' },
        data: expect.objectContaining({
          emailNormalized: 'new@example.test',
          emailVerifiedAt: null,
        }),
      }),
    );
    expect(deps.transaction.session.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: 'admin-id', revokedAt: null },
        data: expect.objectContaining({ revocationReason: 'EMAIL_CHANGED' }),
      }),
    );
    expect(deps.transaction.accountAdminAudit.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ action: 'ADMIN_UPDATE' }),
      }),
    );
  });

  it('prevents deactivation while an administrator owns open occurrences', async () => {
    const deps = createService();
    deps.transaction.user.findUnique
      .mockResolvedValueOnce({ role: 'SUPER_ADMIN', status: 'ACTIVE' } as never)
      .mockResolvedValueOnce({ role: 'ADMIN', status: 'ACTIVE' } as never);
    deps.transaction.occurrence.count.mockResolvedValueOnce(1);

    await expect(
      deps.service.deactivateAdministrator(
        'root-id',
        'admin-id',
        'Role change',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(deps.transaction.user.update).not.toHaveBeenCalled();
  });

  it('records a block review request without changing the blocked account', async () => {
    const deps = createService();
    deps.transaction.user.findUnique.mockResolvedValueOnce({
      role: 'CLIENT',
      status: 'ADMIN_BLOCKED',
    } as never);

    const result = await deps.service.requestBlockReview(
      'blocked-user-id',
      'Please reconsider the account block.',
    );

    expect(result).toMatchObject({ submitted: true });
    expect(result.reviewToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(deps.transaction.accountBlockReview.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ userId: 'blocked-user-id' }),
      }),
    );
    expect(deps.transaction.user.update).not.toHaveBeenCalled();
  });

  it('revokes a block only after an administrator records the review decision', async () => {
    const deps = createService();
    deps.transaction.accountAdminAudit.findFirst.mockResolvedValueOnce({
      actorId: 'another-admin-id',
    } as never);
    deps.transaction.user.findUnique
      .mockResolvedValueOnce({ role: 'ADMIN', status: 'ACTIVE' } as never)
      .mockResolvedValueOnce({ status: 'ADMIN_BLOCKED' } as never);

    await expect(
      deps.service.decideBlockReview(
        'reviewer-id',
        'review-id',
        'REVOKE_BLOCK',
        'Evidence supports restoring access.',
      ),
    ).resolves.toEqual({ decision: 'REVOKE_BLOCK', status: 'ACTIVE' });

    expect(deps.transaction.user.update).toHaveBeenCalledWith({
      where: { id: 'blocked-user-id' },
      data: { status: 'ACTIVE' },
    });
    expect(deps.transaction.accountAdminAudit.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'ADMIN_BLOCK_REVIEW_DECISION',
          targetUserId: 'blocked-user-id',
        }),
      }),
    );
  });
});
