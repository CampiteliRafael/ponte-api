import { ServiceUnavailableException } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';
import { DatabaseHealthController } from './database-health.controller.js';

describe('DatabaseHealthController', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns success only after the database query succeeds', async () => {
    const queryRaw = vi.fn().mockResolvedValue([{ '?column?': 1 }]);
    const controller = new DatabaseHealthController({
      $queryRaw: queryRaw,
    } as unknown as PrismaService);

    await expect(controller.checkDatabase()).resolves.toEqual({
      service: 'ponte-payments-api',
      status: 'ok',
      database: 'ok',
    });
    expect(queryRaw).toHaveBeenCalledOnce();
  });

  it('returns a safe service-unavailable error when the query fails', async () => {
    const queryRaw = vi
      .fn()
      .mockRejectedValue(new Error('private database connection details'));
    const controller = new DatabaseHealthController({
      $queryRaw: queryRaw,
    } as unknown as PrismaService);

    try {
      await controller.checkDatabase();
      throw new Error('Expected database health check to fail');
    } catch (error) {
      expect(error).toBeInstanceOf(ServiceUnavailableException);
      expect((error as ServiceUnavailableException).getStatus()).toBe(503);
      expect(
        JSON.stringify((error as ServiceUnavailableException).getResponse()),
      ).not.toContain('private database connection details');
    }
  });
});
