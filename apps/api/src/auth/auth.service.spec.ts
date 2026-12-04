import { describe, expect, it, vi } from 'vitest';
import {
  ForbiddenException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthService } from './auth.service.js';

function createDependencies() {
  const user = {
    id: 'user-id',
    fullName: 'Test User',
    email: 'test@example.test',
    emailVerifiedAt: null,
    role: 'CLIENT',
    status: 'ACTIVE' as 'ACTIVE' | 'ADMIN_BLOCKED' | 'DEACTIVATED',
    passwordHash: 'argon-hash',
    passwordChangeRequired: false,
  };
  const updateUserMany = vi.fn(async () => ({ count: 1 }));
  const transaction = {
    user: { updateMany: updateUserMany },
    session: {
      updateMany: vi.fn(async () => ({ count: 2 })),
    },
    sessionAuditEvent: {
      create: vi.fn(async () => ({})),
    },
  };
  const prisma = {
    user: {
      findUnique: vi.fn(async (): Promise<typeof user | null> => user),
      updateMany: updateUserMany,
    },
    $transaction: vi.fn(
      async <T>(callback: (tx: typeof transaction) => Promise<T>) =>
        callback(transaction),
    ),
  };
  const passwordHasher = {
    verify: vi.fn(async () => true),
    hash: vi.fn(async () => 'dummy-hash'),
  };
  const identifiers = {
    deriveForLookup: vi.fn((_value: string, purpose: string) => ({
      active: {
        version: 'v1',
        digest: purpose === 'ACCOUNT' ? 'a'.repeat(64) : 'b'.repeat(64),
      },
    })),
  };
  const attempts = {
    recordInvalidAttempt: vi.fn(
      async (): Promise<{
        penaltyActive: boolean;
        penaltyUntil: Date | null;
        delayMs: number;
      }> => ({
        penaltyActive: false,
        penaltyUntil: null,
        delayMs: 0,
      }),
    ),
    recordSuccessfulAttempt: vi.fn(async () => undefined),
  };
  const sessions = {
    create: vi.fn(async () => ({
      sessionId: 'session-id',
      cookieValue: 'session-cookie',
      csrfToken: 'csrf-token',
      idleExpiresAt: new Date(Date.now() + 30 * 60_000),
      absoluteExpiresAt: new Date(Date.now() + 24 * 60 * 60_000),
    })),
    logout: vi.fn(async () => true),
  };
  const loginDelay = { wait: vi.fn(async () => undefined) };
  return {
    service: new AuthService(
      prisma as never,
      passwordHasher as never,
      identifiers as never,
      attempts as never,
      sessions as never,
      loginDelay as never,
    ),
    user,
    prisma,
    transaction,
    passwordHasher,
    identifiers,
    attempts,
    sessions,
    loginDelay,
  };
}

describe('AuthService', () => {
  it('authenticates an unverified account and creates a persisted session', async () => {
    const deps = createDependencies();
    const result = await deps.service.login(
      { email: ' TEST@example.test ', password: 'correct-password' },
      '203.0.113.10',
    );

    expect(result.user.emailVerifiedAt).toBeNull();
    expect(result.user.role).toBe('CLIENT');
    expect(result.user.status).toBe('ACTIVE');
    expect(result.user.passwordChangeRequired).toBe(false);
    expect(deps.passwordHasher.verify).toHaveBeenCalledWith(
      'correct-password',
      'argon-hash',
      undefined,
    );
    expect(deps.attempts.recordSuccessfulAttempt).toHaveBeenCalledOnce();
    expect(deps.sessions.create).toHaveBeenCalledWith('user-id');
  });

  it('uses Argon2 hashing for unknown accounts and records a generic failure', async () => {
    const deps = createDependencies();
    deps.prisma.user.findUnique.mockResolvedValueOnce(null);

    await expect(
      deps.service.login(
        { email: 'missing@example.test', password: 'some-password' },
        '203.0.113.10',
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(deps.passwordHasher.hash).toHaveBeenCalledWith(
      'some-password',
      undefined,
    );
    expect(deps.passwordHasher.verify).not.toHaveBeenCalled();
    expect(deps.attempts.recordInvalidAttempt).toHaveBeenCalledOnce();
    expect(deps.sessions.create).not.toHaveBeenCalled();
  });

  it('records invalid credentials and applies the progressive delay', async () => {
    const deps = createDependencies();
    deps.passwordHasher.verify.mockResolvedValueOnce(false);
    deps.attempts.recordInvalidAttempt.mockResolvedValueOnce({
      penaltyActive: true,
      penaltyUntil: new Date(Date.now() + 60_000),
      delayMs: 250,
    });

    await expect(
      deps.service.login(
        { email: 'test@example.test', password: 'wrong-password' },
        '203.0.113.10',
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(deps.loginDelay.wait).toHaveBeenCalledWith(250, undefined);
    expect(deps.sessions.create).not.toHaveBeenCalled();
  });

  it('does not create a session when the client disconnects during Argon2 verification', async () => {
    const deps = createDependencies();
    const controller = new AbortController();
    deps.passwordHasher.verify.mockImplementationOnce(async () => {
      controller.abort();
      return true;
    });

    await expect(
      deps.service.login(
        { email: 'test@example.test', password: 'correct-password' },
        '203.0.113.10',
        controller.signal,
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);

    expect(deps.passwordHasher.verify).toHaveBeenCalledWith(
      'correct-password',
      'argon-hash',
      controller.signal,
    );
    expect(deps.sessions.create).not.toHaveBeenCalled();
    expect(deps.attempts.recordSuccessfulAttempt).not.toHaveBeenCalled();
  });

  it('revokes a newly-created session when the client disconnects during success persistence', async () => {
    const deps = createDependencies();
    const controller = new AbortController();
    deps.attempts.recordSuccessfulAttempt.mockImplementationOnce(async () => {
      controller.abort();
    });

    await expect(
      deps.service.login(
        { email: 'test@example.test', password: 'correct-password' },
        '203.0.113.10',
        controller.signal,
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);

    expect(deps.sessions.create).toHaveBeenCalledOnce();
    expect(deps.sessions.logout).toHaveBeenCalledWith('session-id');
  });

  it('does not delay or reject correct credentials during automatic penalty', async () => {
    const deps = createDependencies();
    const result = await deps.service.login(
      { email: 'test@example.test', password: 'correct-password' },
      '203.0.113.10',
    );
    expect(result.session.sessionId).toBe('session-id');
    expect(deps.loginDelay.wait).not.toHaveBeenCalled();
  });

  it.each(['ADMIN_BLOCKED', 'DEACTIVATED'] as const)(
    'rejects valid credentials for an account in %s status',
    async (status) => {
      const deps = createDependencies();
      deps.user.status = status;

      await expect(
        deps.service.login(
          { email: 'test@example.test', password: 'correct-password' },
          '203.0.113.10',
        ),
      ).rejects.toMatchObject({
        constructor: ForbiddenException,
        message:
          'Esta conta está temporariamente indisponível. Entre em contato com o suporte.',
      });

      expect(deps.passwordHasher.verify).toHaveBeenCalledOnce();
      expect(deps.attempts.recordSuccessfulAttempt).not.toHaveBeenCalled();
      expect(deps.attempts.recordInvalidAttempt).not.toHaveBeenCalled();
      expect(deps.sessions.create).not.toHaveBeenCalled();
      expect(deps.loginDelay.wait).not.toHaveBeenCalled();
    },
  );

  it('does not disclose blocked account status when the password is invalid', async () => {
    const deps = createDependencies();
    deps.user.status = 'ADMIN_BLOCKED';
    deps.passwordHasher.verify.mockResolvedValueOnce(false);

    await expect(
      deps.service.login(
        { email: 'test@example.test', password: 'incorrect-password' },
        '203.0.113.10',
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(deps.attempts.recordInvalidAttempt).toHaveBeenCalledOnce();
  });

  it('fails closed when the client IP is unavailable', async () => {
    const deps = createDependencies();
    await expect(
      deps.service.login(
        { email: 'test@example.test', password: 'correct-password' },
        '',
      ),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(deps.sessions.create).not.toHaveBeenCalled();
  });

  it('rejects malformed credentials before database work', async () => {
    const deps = createDependencies();
    await expect(
      deps.service.login({ email: '', password: '' }, '203.0.113.10'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(deps.prisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('changes the temporary password and clears the forced-change flag', async () => {
    const deps = createDependencies();
    deps.user.passwordChangeRequired = true;
    deps.passwordHasher.verify
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false);

    await expect(
      deps.service.changeInitialPassword(
        'user-id',
        'temporary-password',
        'personal-password',
      ),
    ).resolves.toBeUndefined();

    expect(deps.passwordHasher.hash).toHaveBeenCalledWith('personal-password');
    expect(deps.prisma.user.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'user-id',
        passwordHash: 'argon-hash',
        passwordChangeRequired: true,
        status: 'ACTIVE',
      },
      data: {
        passwordHash: 'dummy-hash',
        passwordChangeRequired: false,
      },
    });
    expect(deps.transaction.session.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-id', revokedAt: null },
      data: {
        revokedAt: expect.any(Date),
        revocationReason: 'PASSWORD_CHANGED',
      },
    });
    expect(deps.transaction.sessionAuditEvent.create).toHaveBeenCalledOnce();
  });

  it('rejects an incorrect temporary password without changing the account', async () => {
    const deps = createDependencies();
    deps.user.passwordChangeRequired = true;
    deps.passwordHasher.verify.mockResolvedValueOnce(false);

    await expect(
      deps.service.changeInitialPassword(
        'user-id',
        'incorrect-password',
        'personal-password',
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(deps.prisma.user.updateMany).not.toHaveBeenCalled();
  });

  it('authenticates blocked users for a review request without creating a session', async () => {
    const deps = createDependencies();
    deps.user.status = 'ADMIN_BLOCKED';
    const userId = await deps.service.verifyBlockedAccountCredentials(
      { email: 'test@example.test', password: 'correct-password' },
      '203.0.113.10',
    );

    expect(userId).toBe('user-id');
    expect(deps.attempts.recordSuccessfulAttempt).toHaveBeenCalledOnce();
    expect(deps.sessions.create).not.toHaveBeenCalled();
  });

  it('throttles invalid credentials submitted to the block-review flow', async () => {
    const deps = createDependencies();
    deps.user.status = 'ADMIN_BLOCKED';
    deps.passwordHasher.verify.mockResolvedValueOnce(false);

    await expect(
      deps.service.verifyBlockedAccountCredentials(
        { email: 'test@example.test', password: 'wrong-password' },
        '203.0.113.10',
      ),
    ).resolves.toBeNull();

    expect(deps.attempts.recordInvalidAttempt).toHaveBeenCalledOnce();
    expect(deps.sessions.create).not.toHaveBeenCalled();
  });
});
