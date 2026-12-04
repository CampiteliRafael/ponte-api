import { describe, expect, it, vi } from 'vitest';
import { AuthRetentionService } from './auth-retention.service.js';

describe('AuthRetentionService', () => {
  it('rejects invalid cleanup timestamps before opening a transaction', async () => {
    const prisma = { $transaction: vi.fn() };
    const service = new AuthRetentionService(prisma as never);

    await expect(
      service.cleanupExpiredRecords(new Date(Number.NaN)),
    ).rejects.toThrow(TypeError);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects batch sizes outside the supported bounds', async () => {
    const prisma = { $transaction: vi.fn() };
    const service = new AuthRetentionService(prisma as never);

    for (const batchSize of [0, -1, 1.5, 1_001, Number.NaN]) {
      await expect(
        service.cleanupExpiredRecords(new Date(), batchSize),
      ).rejects.toThrow(TypeError);
    }
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
