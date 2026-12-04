import { describe, expect, it, vi } from 'vitest';
import { SessionService } from './session.service.js';

function createService(passwordChangeRequired: boolean) {
  const session = {
    id: 'session-id',
    userId: 'user-id',
    absoluteExpiresAt: new Date(Date.now() + 60 * 60_000),
    idleExpiresAt: new Date(Date.now() + 30 * 60_000),
    revokedAt: null,
  };
  const transaction = {
    $queryRaw: vi.fn(async () => []),
    user: {
      findUnique: vi.fn(async () => ({
        status: 'ACTIVE',
        passwordChangeRequired,
      })),
    },
    session: {
      findUnique: vi.fn(async () => session),
      updateMany: vi.fn(async () => ({ count: 1 })),
      findFirst: vi.fn(async () => session),
    },
    sessionAuditEvent: { create: vi.fn(async () => ({})) },
  };
  const prisma = {
    $transaction: vi.fn(
      async <T>(callback: (tx: typeof transaction) => Promise<T>) =>
        callback(transaction),
    ),
  };
  return {
    service: new SessionService(prisma as never),
    transaction,
  };
}

describe('SessionService forced password change', () => {
  it('does not renew a session while the initial password change is required', async () => {
    const deps = createService(true);

    await expect(
      deps.service.validateAndTouch('session-cookie'),
    ).resolves.toBeNull();

    expect(deps.transaction.session.updateMany).not.toHaveBeenCalled();
    expect(deps.transaction.sessionAuditEvent.create).not.toHaveBeenCalled();
  });

  it('allows the session through only for the password-change flow', async () => {
    const deps = createService(true);

    await expect(
      deps.service.validateAndTouch('session-cookie', new Date(), true),
    ).resolves.toMatchObject({ id: 'session-id' });

    expect(deps.transaction.session.updateMany).toHaveBeenCalledOnce();
    expect(deps.transaction.sessionAuditEvent.create).toHaveBeenCalledOnce();
  });
});
