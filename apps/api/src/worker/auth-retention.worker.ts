import { Queue, Worker } from 'bullmq';
import { Redis } from 'ioredis';

export const AUTH_RETENTION_QUEUE_NAME = 'auth-retention';
export const AUTH_RETENTION_JOB_NAME = 'cleanup-expired-auth-records';
export const AUTH_RETENTION_SCHEDULER_ID = 'auth-retention-hourly';
export const AUTH_RETENTION_INTERVAL_MS = 60 * 60_000;

export function parseRedisConnectionOptions(
  redisUrl: string,
  maxRetriesPerRequest: number | null,
) {
  let url: URL;
  try {
    url = new URL(redisUrl);
  } catch {
    throw new TypeError('A valid Redis URL is required.');
  }

  if (
    (url.protocol !== 'redis:' && url.protocol !== 'rediss:') ||
    url.hostname.length === 0 ||
    url.search.length > 0 ||
    url.hash.length > 0
  ) {
    throw new TypeError('A valid Redis URL is required.');
  }

  const databasePath = url.pathname.replace(/^\//, '');
  if (databasePath !== '' && !/^\d+$/.test(databasePath)) {
    throw new TypeError(
      'Redis URL database path must be a non-negative integer.',
    );
  }

  const port = url.port === '' ? 6379 : Number(url.port);
  const database = databasePath === '' ? 0 : Number(databasePath);
  if (
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65_535 ||
    !Number.isSafeInteger(database)
  ) {
    throw new TypeError('Redis URL port and database must be valid.');
  }

  try {
    return {
      host: url.hostname.replace(/^\[|\]$/g, ''),
      port,
      db: database,
      maxRetriesPerRequest,
      ...(url.username ? { username: decodeURIComponent(url.username) } : {}),
      ...(url.password ? { password: decodeURIComponent(url.password) } : {}),
      ...(url.protocol === 'rediss:' ? { tls: {} } : {}),
    };
  } catch {
    throw new TypeError('Redis URL credentials must be valid URL encoding.');
  }
}

const queueConnections = new WeakMap<Queue, Redis>();
const workerConnections = new WeakMap<Worker, Redis>();

async function closeRedisConnection(connection: Redis) {
  if (connection.status === 'end') return;
  try {
    await connection.quit();
  } catch {
    connection.disconnect();
  }
}

export function createAuthRetentionQueue(
  redisUrl: string,
  queueName = AUTH_RETENTION_QUEUE_NAME,
) {
  const connection = new Redis(parseRedisConnectionOptions(redisUrl, 1));
  const queue = new Queue(queueName, { connection });
  queueConnections.set(queue, connection);
  return queue;
}

export async function closeAuthRetentionQueue(queue: Queue) {
  const connection = queueConnections.get(queue);
  try {
    await queue.close();
  } finally {
    if (connection) {
      queueConnections.delete(queue);
      await closeRedisConnection(connection);
    }
  }
}

export function createAuthRetentionWorker(
  redisUrl: string,
  cleanup: () => Promise<unknown>,
  queueName = AUTH_RETENTION_QUEUE_NAME,
) {
  const connection = new Redis(parseRedisConnectionOptions(redisUrl, null));
  const worker = new Worker(
    queueName,
    async (job) => {
      if (job.name !== AUTH_RETENTION_JOB_NAME) {
        throw new Error('Unsupported auth retention job.');
      }
      return cleanup();
    },
    {
      connection,
      concurrency: 1,
      lockDuration: 5 * 60_000,
    },
  );
  workerConnections.set(worker, connection);
  return worker;
}

export async function closeAuthRetentionWorker(worker: Worker) {
  const connection = workerConnections.get(worker);
  try {
    await worker.close();
  } finally {
    if (connection) {
      workerConnections.delete(worker);
      await closeRedisConnection(connection);
    }
  }
}

export async function registerAuthRetentionScheduler(
  queue: Queue,
  schedulerId = AUTH_RETENTION_SCHEDULER_ID,
  intervalMs = AUTH_RETENTION_INTERVAL_MS,
) {
  if (
    schedulerId.trim().length === 0 ||
    !Number.isInteger(intervalMs) ||
    intervalMs < 60_000
  ) {
    throw new TypeError('A valid scheduler ID and interval are required.');
  }

  return queue.upsertJobScheduler(
    schedulerId,
    { every: intervalMs },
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
}
