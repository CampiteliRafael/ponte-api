import { describe, expect, it, vi } from 'vitest';
import type { Queue } from 'bullmq';
import {
  AUTH_RETENTION_INTERVAL_MS,
  AUTH_RETENTION_JOB_NAME,
  AUTH_RETENTION_SCHEDULER_ID,
  createAuthRetentionQueue,
  createAuthRetentionWorker,
  parseRedisConnectionOptions,
  registerAuthRetentionScheduler,
} from './auth-retention.worker.js';

describe('auth retention worker configuration', () => {
  it('parses Redis credentials, database, port and TLS options', () => {
    expect(
      parseRedisConnectionOptions('redis://:secret@localhost:6380/2', 1),
    ).toEqual({
      host: 'localhost',
      port: 6380,
      db: 2,
      password: 'secret',
      maxRetriesPerRequest: 1,
    });

    expect(
      parseRedisConnectionOptions('rediss://worker:secret@[::1]:6381/0', null),
    ).toEqual({
      host: '::1',
      port: 6381,
      db: 0,
      username: 'worker',
      password: 'secret',
      maxRetriesPerRequest: null,
      tls: {},
    });
  });

  it('rejects unsupported or malformed Redis URLs', () => {
    for (const value of [
      'http://localhost:6379',
      'redis:///0',
      'redis://localhost/not-a-database',
      'redis://localhost:6379/0?unsafe=true',
      'redis://localhost:70000/0',
    ]) {
      expect(() => parseRedisConnectionOptions(value, 1)).toThrow(TypeError);
    }
    expect(() => createAuthRetentionQueue('http://localhost')).toThrow(
      TypeError,
    );
    expect(() =>
      createAuthRetentionWorker('http://localhost', async () => ({
        sessions: 0,
        sessionAuditEvents: 0,
        accountAdminAudits: 0,
        emailVerificationTokens: 0,
        securityAlerts: 0,
        authAttemptEvents: 0,
        authAttemptStates: 0,
      })),
    ).toThrow(TypeError);
  });

  it('registers one stable hourly scheduler with retry policy', async () => {
    const queue = {
      upsertJobScheduler: vi.fn().mockResolvedValue(undefined),
    } as unknown as Queue;

    await registerAuthRetentionScheduler(queue);

    expect(queue.upsertJobScheduler).toHaveBeenCalledOnce();
    expect(queue.upsertJobScheduler).toHaveBeenCalledWith(
      AUTH_RETENTION_SCHEDULER_ID,
      { every: AUTH_RETENTION_INTERVAL_MS },
      {
        name: AUTH_RETENTION_JOB_NAME,
        data: {},
        opts: {
          attempts: 5,
          backoff: { type: 'exponential', delay: 30_000 },
          removeOnComplete: 100,
          removeOnFail: 500,
        },
      },
    );
  });

  it('rejects invalid scheduler intervals', async () => {
    const queue = {
      upsertJobScheduler: vi.fn(),
    } as unknown as Queue;
    await expect(
      registerAuthRetentionScheduler(queue, 'invalid', 30_000),
    ).rejects.toThrow(TypeError);
    expect(queue.upsertJobScheduler).not.toHaveBeenCalled();
  });
});
