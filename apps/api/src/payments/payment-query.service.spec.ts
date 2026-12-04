import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PaymentQueryService } from './payment-query.service.js';

const clientId = '123e4567-e89b-42d3-a456-426614174000';
const paymentId = '123e4567-e89b-42d3-a456-426614174001';

describe('PaymentQueryService', () => {
  const findUnique = vi.fn();
  const findMany = vi.fn();
  const count = vi.fn();
  const findFirst = vi.fn();
  const transaction = vi.fn();
  let service: PaymentQueryService;

  beforeEach(() => {
    vi.clearAllMocks();
    findUnique.mockResolvedValue({ role: 'CLIENT', status: 'ACTIVE' });
    findMany.mockResolvedValue([]);
    count.mockResolvedValue(0);
    findFirst.mockResolvedValue(null);
    transaction.mockImplementation((operations: Promise<unknown>[]) =>
      Promise.all(operations),
    );
    service = new PaymentQueryService({
      user: { findUnique },
      payment: { findMany, count, findFirst },
      $transaction: transaction,
    } as never);
  });

  it('lists only the authenticated client payments with stable pagination', async () => {
    const result = await service.listForClient(clientId, 2, 10);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { contract: { clientId } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: 10,
        take: 10,
      }),
    );
    expect(count).toHaveBeenCalledWith({ where: { contract: { clientId } } });
    expect(result.pagination).toEqual({
      page: 2,
      limit: 10,
      total: 0,
      totalPages: 0,
    });
  });

  it('applies stage and status filters without removing ownership scope', async () => {
    await service.listForClient(clientId, 1, 20, 'INITIAL', 'PENDING');
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { contract: { clientId }, stage: 'INITIAL', status: 'PENDING' },
      }),
    );
  });

  it('rejects payment history access for a non-client account', async () => {
    findUnique.mockResolvedValueOnce({ role: 'PROVIDER', status: 'ACTIVE' });
    await expect(service.listForClient(clientId)).rejects.toThrow(
      'Only active clients can consult payments.',
    );
    expect(findMany).not.toHaveBeenCalled();
  });

  it('does not disclose a payment that belongs to another client', async () => {
    await expect(service.getForClient(clientId, paymentId)).rejects.toThrow(
      'Payment not found.',
    );
    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: paymentId, contract: { clientId } },
      }),
    );
  });

  it('rejects malformed payment identifiers as not found', async () => {
    await expect(service.getForClient(clientId, 'not-a-uuid')).rejects.toThrow(
      'Payment not found.',
    );
    expect(findFirst).not.toHaveBeenCalled();
  });
});
