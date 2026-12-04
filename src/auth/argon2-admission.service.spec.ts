import { describe, expect, it, vi } from 'vitest';
import type { Pool, PoolClient } from 'pg';
import {
  Argon2AdmissionCancelledError,
  Argon2AdmissionService,
  Argon2AdmissionUnavailableError,
} from './argon2-admission.service.js';

function createPool(locks: boolean[]) {
  const query = vi.fn(async (statement: string | { text?: string }) => {
    const text = typeof statement === 'string' ? statement : statement.text;
    if (text?.includes('pg_try_advisory_lock')) {
      return { rows: [{ locked: locks.shift() ?? false }] };
    }
    return { rows: [] };
  });
  const release = vi.fn();
  const client = { query, release } as unknown as PoolClient;
  const connect = vi.fn(async () => client);
  const end = vi.fn(async () => undefined);
  return {
    pool: { connect, end } as unknown as Pool,
    query,
    release,
    connect,
    end,
  };
}

describe('Argon2AdmissionService', () => {
  it('runs the operation while holding one global active lock', async () => {
    const database = createPool([true]);
    const service = new Argon2AdmissionService(database.pool);
    const operation = vi.fn(async () => 'verified');

    await expect(service.run(operation)).resolves.toBe('verified');
    expect(operation).toHaveBeenCalledOnce();
    expect(database.query).toHaveBeenCalledTimes(2);
    expect(database.query).toHaveBeenNthCalledWith(
      1,
      'SELECT pg_try_advisory_lock($1::bigint) AS locked',
      ['2026112901001'],
    );
    expect(database.release).toHaveBeenCalledWith(false);
  });

  it('waits for and acquires a global active lock', async () => {
    const database = createPool([false, false, false, false, true, true]);
    const service = new Argon2AdmissionService(database.pool);

    await expect(service.run(async () => 'queued')).resolves.toBe('queued');
    expect(database.query).toHaveBeenCalledTimes(10);
    expect(database.release).toHaveBeenCalledWith(false);
  });

  it('rejects when all active and queue locks are occupied', async () => {
    const database = createPool(Array(12).fill(false));
    const service = new Argon2AdmissionService(database.pool);

    await expect(service.run(async () => true)).rejects.toBeInstanceOf(
      Argon2AdmissionUnavailableError,
    );
    expect(database.release).toHaveBeenCalledOnce();
  });

  it('releases the active lock when verification throws', async () => {
    const database = createPool([true]);
    const service = new Argon2AdmissionService(database.pool);

    await expect(
      service.run(async () => {
        throw new Error('hash verification failed');
      }),
    ).rejects.toThrow('hash verification failed');
    expect(database.query).toHaveBeenCalledTimes(2);
  });

  it('fails closed when PostgreSQL cannot provide a client', async () => {
    const pool = {
      connect: vi.fn().mockRejectedValue(new Error('database unavailable')),
      end: vi.fn(async () => undefined),
    } as unknown as Pool;
    const service = new Argon2AdmissionService(pool);
    const operation = vi.fn(async () => true);

    await expect(service.run(operation)).rejects.toBeInstanceOf(
      Argon2AdmissionUnavailableError,
    );
    expect(operation).not.toHaveBeenCalled();
  });

  it('discards a connection when lock acquisition fails', async () => {
    const query = vi.fn().mockRejectedValue(new Error('database unavailable'));
    const release = vi.fn();
    const client = { query, release } as unknown as PoolClient;
    const pool = {
      connect: vi.fn(async () => client),
      end: vi.fn(async () => undefined),
    } as unknown as Pool;
    const service = new Argon2AdmissionService(pool);
    const operation = vi.fn(async () => true);

    await expect(service.run(operation)).rejects.toBeInstanceOf(
      Argon2AdmissionUnavailableError,
    );
    expect(operation).not.toHaveBeenCalled();
    expect(release).toHaveBeenCalledWith(true);
  });

  it('cancels a queued request and releases its queue lock after disconnect', async () => {
    const controller = new AbortController();
    const query = vi.fn(
      async (statement: string | { text?: string }, values?: unknown[]) => {
        const text = typeof statement === 'string' ? statement : statement.text;
        if (text?.includes('pg_try_advisory_lock')) {
          const locked = values?.[0] === '2026112902001';
          if (locked) controller.abort();
          return { rows: [{ locked }] };
        }
        return { rows: [] };
      },
    );
    const release = vi.fn();
    const client = { query, release } as unknown as PoolClient;
    const pool = {
      connect: vi.fn(async () => client),
      end: vi.fn(async () => undefined),
    } as unknown as Pool;
    const service = new Argon2AdmissionService(pool);
    const operation = vi.fn(async () => true);

    await expect(
      service.run(operation, controller.signal),
    ).rejects.toBeInstanceOf(Argon2AdmissionCancelledError);

    expect(operation).not.toHaveBeenCalled();
    expect(query).toHaveBeenCalledWith(
      'SELECT pg_advisory_unlock($1::bigint)',
      ['2026112902001'],
    );
    expect(release).toHaveBeenCalledWith(false);
  });

  it('rejects an already-aborted request before acquiring a database connection', async () => {
    const database = createPool([]);
    const service = new Argon2AdmissionService(database.pool);
    const controller = new AbortController();
    controller.abort();
    const operation = vi.fn(async () => true);

    await expect(
      service.run(operation, controller.signal),
    ).rejects.toBeInstanceOf(Argon2AdmissionCancelledError);

    expect(database.connect).not.toHaveBeenCalled();
    expect(operation).not.toHaveBeenCalled();
  });

  it('closes its PostgreSQL pool on module shutdown', async () => {
    const database = createPool([]);
    const service = new Argon2AdmissionService(database.pool);

    await service.onModuleDestroy();

    expect(database.end).toHaveBeenCalledOnce();
  });
});
