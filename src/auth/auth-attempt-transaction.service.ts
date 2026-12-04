import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface AuthAttemptLockIdentifier {
  identifierType: 'ACCOUNT' | 'IP';
  version: string;
  digest: string;
}

// Stable cross-version lock namespace; do not rename with product branding.
const LOCK_NAMESPACE = 'juntosefaz/auth-attempt-state-lock/v1';

function toAdvisoryLockKey(identifier: AuthAttemptLockIdentifier): bigint {
  if (
    (identifier.identifierType !== 'ACCOUNT' &&
      identifier.identifierType !== 'IP') ||
    !/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(identifier.version) ||
    !/^[0-9a-f]{64}$/.test(identifier.digest)
  ) {
    throw new TypeError(
      'A valid versioned authentication identifier is required.',
    );
  }

  const material = [
    LOCK_NAMESPACE,
    identifier.identifierType,
    identifier.version,
    identifier.digest,
  ].join(':');

  return createHash('sha256')
    .update(material, 'utf8')
    .digest()
    .readBigInt64BE();
}

export function getAuthAttemptAdvisoryLockKeys(
  identifiers: readonly AuthAttemptLockIdentifier[],
): bigint[] {
  if (identifiers.length === 0) {
    throw new TypeError('At least one authentication identifier is required.');
  }

  return [...new Set(identifiers.map(toAdvisoryLockKey).map(String))]
    .map(BigInt)
    .sort((left, right) => (left < right ? -1 : left > right ? 1 : 0));
}

@Injectable()
export class AuthAttemptTransactionService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Serializes every operation touching the supplied account/IP HMAC states.
   * Callers must include both active and previous key candidates during
   * rotation. Locks are transaction-scoped and always acquired in one order.
   */
  async runWithIdentifierLocks<T>(
    identifiers: readonly AuthAttemptLockIdentifier[],
    operation: (transaction: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    const lockKeys = getAuthAttemptAdvisoryLockKeys(identifiers);

    return this.prisma.$transaction(async (transaction) => {
      for (const lockKey of lockKeys) {
        await transaction.$queryRaw<Array<{ locked: number }>>`
          SELECT 1 AS locked
          FROM (
            SELECT pg_advisory_xact_lock(${lockKey.toString()}::bigint)
          ) AS acquired
        `;
      }

      return operation(transaction);
    });
  }
}
