import {
  BadRequestException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { AccountAdminController } from './account-admin.controller.js';

function createController() {
  const sessions = {
    validateAndTouch: vi.fn(
      async (): Promise<{ id: string; userId: string } | null> => ({
        id: 'session-id',
        userId: 'admin-id',
      }),
    ),
    verifyCsrfToken: vi.fn(async () => true),
  };
  const accountStatus = {
    block: vi.fn(async () => ({ status: 'ADMIN_BLOCKED', revokedSessions: 2 })),
    unblock: vi.fn(async () => ({ status: 'ACTIVE', revokedSessions: 0 })),
  };
  const accountManagement = {
    listAdministrators: vi.fn(async () => []),
    createAdministrator: vi.fn(async () => ({})),
    deactivateAdministrator: vi.fn(async () => ({})),
    reactivateAdministrator: vi.fn(async () => ({})),
  };
  const controller = new AccountAdminController(
    sessions as never,
    accountStatus as never,
    accountManagement as never,
  );
  const request = {
    headers: {
      cookie: 'ponte_session=session-cookie; ponte_csrf=csrf-cookie',
      'x-csrf-token': 'csrf-cookie',
    },
  };
  return { controller, sessions, accountStatus, accountManagement, request };
}

describe('AccountAdminController', () => {
  it('blocks an account with a reason after session and CSRF validation', async () => {
    const { controller, sessions, accountStatus, request } = createController();
    await expect(
      controller.block(
        '123e4567-e89b-42d3-a456-426614174000',
        { reason: 'Confirmed abuse report' },
        request as never,
      ),
    ).resolves.toEqual({ status: 'ADMIN_BLOCKED', revokedSessions: 2 });

    expect(sessions.validateAndTouch).toHaveBeenCalledWith('session-cookie');
    expect(sessions.verifyCsrfToken).toHaveBeenCalledWith(
      'session-id',
      'csrf-cookie',
    );
    expect(accountStatus.block).toHaveBeenCalledWith(
      'admin-id',
      '123e4567-e89b-42d3-a456-426614174000',
      'Confirmed abuse report',
    );
  });

  it('rejects requests without an authenticated session', async () => {
    const { controller, sessions, accountStatus, request } = createController();
    sessions.validateAndTouch.mockResolvedValueOnce(null);
    await expect(
      controller.block(
        '123e4567-e89b-42d3-a456-426614174000',
        { reason: 'Confirmed abuse report' },
        request as never,
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(accountStatus.block).not.toHaveBeenCalled();
  });

  it('rejects malformed target identifiers', async () => {
    const { controller, sessions, accountStatus, request } = createController();
    await expect(
      controller.block(
        'not-a-uuid',
        { reason: 'Confirmed abuse report' },
        request as never,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(sessions.validateAndTouch).not.toHaveBeenCalled();
    expect(accountStatus.block).not.toHaveBeenCalled();
  });

  it('rejects missing, blank and oversized reasons before domain action', async () => {
    const { controller, accountStatus, request } = createController();
    const userId = '123e4567-e89b-42d3-a456-426614174000';
    for (const reason of [undefined, '', '   ', 'x'.repeat(1_001)]) {
      await expect(
        controller.block(userId, { reason }, request as never),
      ).rejects.toThrow();
    }
    expect(accountStatus.block).not.toHaveBeenCalled();
  });

  it('rejects a CSRF token that is not bound to the active session', async () => {
    const { controller, sessions, accountStatus, request } = createController();
    sessions.verifyCsrfToken.mockResolvedValueOnce(false);
    await expect(
      controller.unblock(
        '123e4567-e89b-42d3-a456-426614174000',
        { reason: 'Review approved' },
        request as never,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(accountStatus.unblock).not.toHaveBeenCalled();
  });

  it('rejects duplicate CSRF header values', async () => {
    const { controller, sessions, accountStatus, request } = createController();
    request.headers['x-csrf-token'] = [
      'csrf-cookie',
      'attacker-token',
    ] as never;
    await expect(
      controller.block(
        '123e4567-e89b-42d3-a456-426614174000',
        { reason: 'Confirmed abuse report' },
        request as never,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(sessions.verifyCsrfToken).not.toHaveBeenCalled();
    expect(accountStatus.block).not.toHaveBeenCalled();
  });
});
