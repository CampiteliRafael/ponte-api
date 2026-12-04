import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { SecurityAlertController } from './security-alert.controller.js';

function createController() {
  const sessions = {
    validateAndTouch: vi.fn(
      async (): Promise<{ id: string; userId: string } | null> => ({
        id: 'session-id',
        userId: 'admin-id',
      }),
    ),
  };
  const accountStatus = {
    listSecurityAlerts: vi.fn(async () => ({
      alerts: [{ id: 'alert-id', priority: 'HIGH' }],
      nextCursor: null,
    })),
  };
  const controller = new SecurityAlertController(
    sessions as never,
    accountStatus as never,
  );
  const request = {
    headers: { cookie: 'ponte_session=session-cookie' },
  };
  return { controller, sessions, accountStatus, request };
}

describe('SecurityAlertController', () => {
  it('lists alerts for the authenticated administrator', async () => {
    const { controller, sessions, accountStatus, request } = createController();
    await expect(
      controller.listAlerts('25', undefined, 'HIGH', request as never),
    ).resolves.toMatchObject({
      alerts: [{ id: 'alert-id', priority: 'HIGH' }],
      nextCursor: null,
    });
    expect(sessions.validateAndTouch).toHaveBeenCalledWith('session-cookie');
    expect(accountStatus.listSecurityAlerts).toHaveBeenCalledWith('admin-id', {
      limit: 25,
      priority: 'HIGH',
    });
  });

  it('rejects missing or expired sessions', async () => {
    const { controller, sessions, accountStatus, request } = createController();
    sessions.validateAndTouch.mockResolvedValueOnce(null);
    await expect(
      controller.listAlerts(undefined, undefined, undefined, request as never),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(accountStatus.listSecurityAlerts).not.toHaveBeenCalled();
  });

  it('rejects invalid and repeated query values', async () => {
    const { controller, accountStatus, request } = createController();
    for (const [limit, cursor, priority] of [
      ['0', undefined, undefined],
      ['101', undefined, undefined],
      ['one', undefined, undefined],
      [undefined, 'not-a-uuid', undefined],
      [undefined, undefined, 'CRITICAL'],
      [['10', '20'] as never, undefined, undefined],
      [undefined, ['a', 'b'] as never, undefined],
    ]) {
      await expect(
        controller.listAlerts(
          limit as string | undefined,
          cursor as string | undefined,
          priority as string | undefined,
          request as never,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    }
    expect(accountStatus.listSecurityAlerts).not.toHaveBeenCalled();
  });
  it('rejects missing and duplicate session cookies', async () => {
    const { controller, sessions, accountStatus, request } = createController();
    request.headers.cookie = undefined as never;
    await expect(
      controller.listAlerts(undefined, undefined, undefined, request as never),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    request.headers.cookie = 'ponte_session=first; ponte_session=second';
    await expect(
      controller.listAlerts(undefined, undefined, undefined, request as never),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(sessions.validateAndTouch).not.toHaveBeenCalled();
    expect(accountStatus.listSecurityAlerts).not.toHaveBeenCalled();
  });
});
