import { describe, expect, it, vi } from 'vitest';
import {
  AuthAttemptTransactionService,
  getAuthAttemptAdvisoryLockKeys,
} from './auth-attempt-transaction.service.js';
import type { AuthAttemptLockIdentifier } from './auth-attempt-transaction.service.js';

const account: AuthAttemptLockIdentifier = {
  identifierType: 'ACCOUNT',
  version: 'v2',
  digest: 'a'.repeat(64),
};
const ip: AuthAttemptLockIdentifier = {
  identifierType: 'IP',
  version: 'v2',
  digest: 'b'.repeat(64),
};

describe('getAuthAttemptAdvisoryLockKeys', () => {
  it('returns unique signed bigint keys in deterministic numeric order', () => {
    const forward = getAuthAttemptAdvisoryLockKeys([account, ip, account]);
    const reverse = getAuthAttemptAdvisoryLockKeys([account, ip].reverse());

    expect(forward).toEqual(reverse);
    expect(forward).toHaveLength(2);
    expect(forward[0] < forward[1]).toBe(true);
  });

  it('preserves the established advisory lock identity', () => {
    expect(getAuthAttemptAdvisoryLockKeys([account])).toEqual([
      3772010399128986590n,
    ]);
  });

  it('distinguishes identifier type and key version', () => {
    const keys = getAuthAttemptAdvisoryLockKeys([
      account,
      { ...account, identifierType: 'IP' },
      { ...account, version: 'v1' },
    ]);

    expect(new Set(keys.map(String)).size).toBe(3);
  });

  it('rejects missing identifiers and malformed HMAC digests', () => {
    expect(() => getAuthAttemptAdvisoryLockKeys([])).toThrow(TypeError);
    expect(() =>
      getAuthAttemptAdvisoryLockKeys([{ ...account, digest: 'invalid' }]),
    ).toThrow(TypeError);
  });
});

describe('AuthAttemptTransactionService', () => {
  it('acquires sorted transaction-scoped locks before executing the operation', async () => {
    const queries: string[] = [];
    const transaction = {
      $queryRaw: vi.fn(
        async (query: TemplateStringsArray, ...values: unknown[]) => {
          queries.push(query.join('?') + String(values[0]));
          return [];
        },
      ),
    };
    const prisma = {
      $transaction: vi.fn(
        async (callback: (tx: typeof transaction) => Promise<unknown>) =>
          callback(transaction),
      ),
    };
    const service = new AuthAttemptTransactionService(prisma as never);
    const operation = vi.fn(async () => 'committed');

    await expect(
      service.runWithIdentifierLocks([ip, account], operation),
    ).resolves.toBe('committed');

    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(transaction.$queryRaw).toHaveBeenCalledTimes(2);
    expect(operation).toHaveBeenCalledOnce();
    expect(queries[0]).toContain('pg_advisory_xact_lock');
    expect(queries[1]).toContain('pg_advisory_xact_lock');
  });

  it('does not execute the operation when acquiring a lock fails', async () => {
    const transaction = {
      $queryRaw: vi.fn().mockRejectedValue(new Error('database unavailable')),
    };
    const prisma = {
      $transaction: vi.fn(
        async (callback: (tx: typeof transaction) => Promise<unknown>) =>
          callback(transaction),
      ),
    };
    const service = new AuthAttemptTransactionService(prisma as never);
    const operation = vi.fn(async () => 'must not run');

    await expect(
      service.runWithIdentifierLocks([account], operation),
    ).rejects.toThrow('database unavailable');
    expect(operation).not.toHaveBeenCalled();
  });
});
