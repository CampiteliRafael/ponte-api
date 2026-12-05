import { randomUUID } from 'node:crypto';
import { config as loadEnv } from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AUTH_RETENTION_JOB_NAME,
  closeAuthRetentionQueue,
  closeAuthRetentionWorker,
  createAuthRetentionQueue,
  createAuthRetentionWorker,
  registerAuthRetentionScheduler,
} from './auth-retention.worker.js';

const envPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../.env',
);
loadEnv({ path: envPath });

const redisUrl = process.env.REDIS_URL;
const describeRedis = redisUrl ? describe : describe.skip;

describeRedis('auth retention BullMQ integration', () => {
  const queues: Array<ReturnType<typeof createAuthRetentionQueue>> = [];
  const workers: Array<ReturnType<typeof createAuthRetentionWorker>> = [];

  afterEach(async () => {
    for (const worker of workers.splice(0)) {
      await closeAuthRetentionWorker(worker);
    }
    for (const queue of queues.splice(0)) {
      await queue.obliterate({ force: true });
      await closeAuthRetentionQueue(queue);
    }
  });

  it('processes the scheduled job once and keeps scheduler registration idempotent', async () => {
    if (!redisUrl) throw new Error('REDIS_URL is required for this test.');

    const queueName = `auth-retention-test-${randomUUID()}`;
    const schedulerId = `${queueName}-scheduler`;
    const cleanupResult = {
      sessions: 1,
      sessionAuditEvents: 2,
      accountAdminAudits: 3,
      emailVerificationTokens: 4,
      securityAlerts: 5,
      authAttemptEvents: 6,
      authAttemptStates: 7,
    };
    const cleanup = vi.fn(async () => cleanupResult);
    const queue = createAuthRetentionQueue(redisUrl, queueName);
    const worker = createAuthRetentionWorker(redisUrl, cleanup, queueName);
    queues.push(queue);
    workers.push(worker);

    await Promise.all([queue.waitUntilReady(), worker.waitUntilReady()]);

    const completed = new Promise<unknown>((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Auth retention job did not complete in time.'));
      }, 10_000);
      worker.on('completed', (job, result) => {
        if (job.name !== AUTH_RETENTION_JOB_NAME) return;
        clearTimeout(timeout);
        resolve(result);
      });
      worker.on('failed', (job, error) => {
        if (job?.name !== AUTH_RETENTION_JOB_NAME) return;
        clearTimeout(timeout);
        reject(error);
      });
    });

    await registerAuthRetentionScheduler(queue, schedulerId, 60_000);
    await registerAuthRetentionScheduler(queue, schedulerId, 60_000);

    const schedulers = await queue.getJobSchedulers(0, 10);
    expect(schedulers).toHaveLength(1);
    await expect(completed).resolves.toEqual(cleanupResult);
    expect(cleanup).toHaveBeenCalledOnce();
  }, 15_000);
});
