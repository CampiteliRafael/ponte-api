import { config } from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AuthRetentionService } from '../auth/auth-retention.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ServiceRequestService } from '../service-requests/service-request.service.js';
import { PaymentGatewayService } from '../payments/payment-gateway.service.js';
import { PaymentService } from '../payments/payment.service.js';
import { NotificationService } from '../notifications/notification.service.js';
import { OccurrenceService } from '../occurrences/occurrence.service.js';
import {
  AUTH_RETENTION_INTERVAL_MS,
  AUTH_RETENTION_JOB_NAME,
  closeAuthRetentionQueue,
  closeAuthRetentionWorker,
  AUTH_RETENTION_QUEUE_NAME,
  createAuthRetentionQueue,
  createAuthRetentionWorker,
  registerAuthRetentionScheduler,
} from './auth-retention.worker.js';

config({
  path: resolve(dirname(fileURLToPath(import.meta.url)), '../../../../.env'),
});

async function startRetentionWorker() {
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) {
    throw new Error('REDIS_URL is required by the retention worker.');
  }

  const prisma = new PrismaService();
  let queue: ReturnType<typeof createAuthRetentionQueue> | undefined;
  let worker: ReturnType<typeof createAuthRetentionWorker> | undefined;
  const closeResources = async () => {
    let closeError: unknown;
    try {
      if (worker) await closeAuthRetentionWorker(worker);
    } catch (error) {
      closeError = error;
    }
    try {
      if (queue) await closeAuthRetentionQueue(queue);
    } catch (error) {
      closeError ??= error;
    }
    try {
      await prisma.$disconnect();
    } catch (error) {
      closeError ??= error;
    }
    if (closeError) throw closeError;
  };

  try {
    await prisma.$connect();
    const retention = new AuthRetentionService(prisma);
    const serviceRequests = new ServiceRequestService(prisma);
    const notifications = new NotificationService(prisma);
    const occurrences = new OccurrenceService(
      prisma,
      notifications,
      new PaymentGatewayService(),
    );
    const payments = new PaymentService(
      prisma,
      new PaymentGatewayService(),
      notifications,
    );
    queue = createAuthRetentionQueue(redisUrl);
    worker = createAuthRetentionWorker(redisUrl, async () => {
      const authCleanup = await retention.cleanupExpiredRecords();
      const expiredRequests = await serviceRequests.expireDueRequests();
      const paymentLifecycle = await payments.processDueDeadlines();
      const occurrenceLifecycle = await occurrences.processDeadlines();
      const expiredNotifications = await notifications.deleteExpired();
      return {
        ...authCleanup,
        serviceRequestsExpired: expiredRequests.count,
        ...paymentLifecycle,
        ...occurrenceLifecycle,
        notificationsDeleted: expiredNotifications.deletedCount,
      };
    });

    worker.on('completed', (job, result) => {
      console.info(
        JSON.stringify({
          event: 'auth-retention-cleanup-completed',
          jobId: job.id,
          counts: result,
        }),
      );
    });
    worker.on('failed', (job, error) => {
      console.error(
        JSON.stringify({
          event: 'auth-retention-cleanup-failed',
          jobId: job?.id ?? null,
          errorName: error.name,
        }),
      );
    });
    worker.on('error', (error) => {
      console.error(
        JSON.stringify({
          event: 'auth-retention-worker-error',
          errorName: error.name,
        }),
      );
    });

    await Promise.all([queue.waitUntilReady(), worker.waitUntilReady()]);
    await registerAuthRetentionScheduler(queue);

    console.info(
      JSON.stringify({
        event: 'auth-retention-worker-ready',
        queue: AUTH_RETENTION_QUEUE_NAME,
        job: AUTH_RETENTION_JOB_NAME,
        intervalMs: AUTH_RETENTION_INTERVAL_MS,
      }),
    );

    let closing = false;
    const shutdown = async () => {
      if (closing) return;
      closing = true;
      await closeResources();
    };
    const handleSignal = () => {
      void shutdown().catch((error: unknown) => {
        console.error(
          JSON.stringify({
            event: 'auth-retention-worker-shutdown-failed',
            errorName: error instanceof Error ? error.name : 'UnknownError',
          }),
        );
        process.exitCode = 1;
      });
    };
    process.once('SIGINT', handleSignal);
    process.once('SIGTERM', handleSignal);
  } catch (error) {
    try {
      await closeResources();
    } catch {
      // Preserve the startup error while still attempting every cleanup.
    }
    throw error;
  }
}

void startRetentionWorker().catch((error: unknown) => {
  console.error(
    JSON.stringify({
      event: 'auth-retention-worker-start-failed',
      errorName: error instanceof Error ? error.name : 'UnknownError',
    }),
  );
  process.exitCode = 1;
});
