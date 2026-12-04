import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool, type PoolClient } from 'pg';

const ACTIVE_LOCKS = [
  2026112901001n,
  2026112901002n,
  2026112901003n,
  2026112901004n,
] as const;
const QUEUE_LOCKS = [
  2026112902001n,
  2026112902002n,
  2026112902003n,
  2026112902004n,
  2026112902005n,
  2026112902006n,
  2026112902007n,
  2026112902008n,
] as const;
const MAX_WAIT_MS = 2_000;
const POLL_INTERVAL_MS = 25;
const MAX_CONNECTIONS = ACTIVE_LOCKS.length + QUEUE_LOCKS.length;

export class Argon2AdmissionCancelledError extends Error {
  constructor() {
    super('The authentication request was cancelled.');
    this.name = 'Argon2AdmissionCancelledError';
  }
}

export class Argon2AdmissionUnavailableError extends Error {
  constructor() {
    super('Authentication is temporarily unavailable.');
    this.name = 'Argon2AdmissionUnavailableError';
  }
}

@Injectable()
export class Argon2AdmissionService implements OnModuleDestroy {
  private readonly pool: Pool;
  private checkedOutConnections = 0;

  constructor(pool?: Pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!pool && !connectionString) {
      throw new Error('DATABASE_URL is required for Argon2 admission.');
    }
    this.pool =
      pool ??
      new Pool({
        connectionString,
        max: MAX_CONNECTIONS,
        connectionTimeoutMillis: MAX_WAIT_MS,
        statement_timeout: MAX_WAIT_MS,
      });
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }

  async run<T>(operation: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    if (signal?.aborted) throw new Argon2AdmissionCancelledError();

    const client = await this.acquireClient();
    let activeLock: bigint | undefined;
    let queueLock: bigint | undefined;
    let discardClient = false;

    try {
      try {
        if (signal?.aborted) throw new Argon2AdmissionCancelledError();
        activeLock = await this.tryAnyLock(client, ACTIVE_LOCKS);
        if (activeLock === undefined) {
          queueLock = await this.tryAnyLock(client, QUEUE_LOCKS);
          if (queueLock === undefined) {
            throw new Argon2AdmissionUnavailableError();
          }

          const deadline = Date.now() + MAX_WAIT_MS;
          while (Date.now() < deadline) {
            await this.waitForPoll(
              Math.min(POLL_INTERVAL_MS, deadline - Date.now()),
              signal,
            );
            if (signal?.aborted) throw new Argon2AdmissionCancelledError();
            if (Date.now() >= deadline) break;
            activeLock = await this.tryAnyLock(client, ACTIVE_LOCKS, deadline);
            if (activeLock !== undefined) break;
          }

          if (activeLock === undefined) {
            throw new Argon2AdmissionUnavailableError();
          }

          await this.setStatementTimeout(client, MAX_WAIT_MS);
          await this.unlock(client, queueLock);
          queueLock = undefined;
        }
        if (signal?.aborted) throw new Argon2AdmissionCancelledError();
      } catch (error) {
        if (
          error instanceof Argon2AdmissionUnavailableError ||
          error instanceof Argon2AdmissionCancelledError
        ) {
          throw error;
        }
        discardClient = true;
        throw new Argon2AdmissionUnavailableError();
      }

      return await operation();
    } finally {
      if (!discardClient) {
        try {
          if (queueLock !== undefined) await this.unlock(client, queueLock);
          if (activeLock !== undefined) await this.unlock(client, activeLock);
        } catch {
          discardClient = true;
        }
      }
      client.release(discardClient);
      this.checkedOutConnections -= 1;
    }
  }

  private waitForPoll(delayMs: number, signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) {
      return Promise.reject(new Argon2AdmissionCancelledError());
    }

    return new Promise<void>((resolve, reject) => {
      let settled = false;
      const cleanup = (): void => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
      };
      const finish = (error?: Error): void => {
        if (settled) return;
        settled = true;
        cleanup();
        if (error) reject(error);
        else resolve();
      };
      const onAbort = (): void => finish(new Argon2AdmissionCancelledError());

      const timer = setTimeout(() => finish(), delayMs);
      signal?.addEventListener('abort', onAbort, { once: true });
      if (signal?.aborted) onAbort();
    });
  }

  private async acquireClient(): Promise<PoolClient> {
    if (this.checkedOutConnections >= MAX_CONNECTIONS) {
      throw new Argon2AdmissionUnavailableError();
    }
    this.checkedOutConnections += 1;
    try {
      return await this.pool.connect();
    } catch {
      this.checkedOutConnections -= 1;
      throw new Argon2AdmissionUnavailableError();
    }
  }

  private async tryAnyLock(
    client: PoolClient,
    keys: readonly bigint[],
    deadline?: number,
  ): Promise<bigint | undefined> {
    for (const key of keys) {
      if (deadline !== undefined) {
        const remainingMs = deadline - Date.now();
        if (remainingMs <= 0) return undefined;
        await this.setStatementTimeout(client, remainingMs);
      }
      const result = await client.query<{ locked: boolean }>(
        'SELECT pg_try_advisory_lock($1::bigint) AS locked',
        [key.toString()],
      );
      if (result.rows[0]?.locked) return key;
    }
    return undefined;
  }

  private async setStatementTimeout(
    client: PoolClient,
    timeoutMs: number,
  ): Promise<void> {
    await client.query("SELECT set_config('statement_timeout', $1, false)", [
      `${timeoutMs}ms`,
    ]);
  }

  private async unlock(client: PoolClient, key: bigint): Promise<void> {
    await this.queryWithTimeout(
      () =>
        client.query('SELECT pg_advisory_unlock($1::bigint)', [key.toString()]),
      MAX_WAIT_MS,
    );
  }

  private async queryWithTimeout<T>(
    query: () => Promise<T>,
    timeoutMs: number,
  ): Promise<T> {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        query(),
        new Promise<never>((_, reject) => {
          timeout = setTimeout(
            () => reject(new Error('PostgreSQL query timed out.')),
            timeoutMs,
          );
        }),
      ]);
    } finally {
      if (timeout !== undefined) clearTimeout(timeout);
    }
  }
}
