import { config as loadEnv } from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import {
  Argon2AdmissionService,
  Argon2AdmissionUnavailableError,
} from './argon2-admission.service.js';

const envPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../../../.env',
);
loadEnv({ path: envPath });

const developmentDatabaseUrl = process.env.DATABASE_URL;
const testDatabaseUrl = process.env.DATABASE_URL_TEST;

const activeLockKeys = [
  '2026112901001',
  '2026112901002',
  '2026112901003',
  '2026112901004',
];
const queueLockKeys = [
  '2026112902001',
  '2026112902002',
  '2026112902003',
  '2026112902004',
  '2026112902005',
  '2026112902006',
  '2026112902007',
  '2026112902008',
];
const allLockKeys = [...activeLockKeys, ...queueLockKeys];

interface AdmissionSlotCounts {
  active: number;
  queued: number;
}

describe.skipIf(!testDatabaseUrl)(
  'Argon2AdmissionService PostgreSQL integration',
  () => {
    let probe: Pool | undefined;
    let services: Argon2AdmissionService[] = [];

    beforeAll(async () => {
      if (!testDatabaseUrl || !developmentDatabaseUrl) {
        throw new Error('DATABASE_URL and DATABASE_URL_TEST are required.');
      }

      const developmentDatabase = new URL(developmentDatabaseUrl);
      const testDatabase = new URL(testDatabaseUrl);
      const localHosts = new Set(['localhost', '127.0.0.1', '::1']);
      const sameHost =
        developmentDatabase.hostname === testDatabase.hostname ||
        (localHosts.has(developmentDatabase.hostname) &&
          localHosts.has(testDatabase.hostname));
      const samePort =
        (developmentDatabase.port || '5432') === (testDatabase.port || '5432');

      if (
        sameHost &&
        samePort &&
        developmentDatabase.pathname === testDatabase.pathname
      ) {
        throw new Error('DATABASE_URL_TEST must use a separate database.');
      }

      probe = new Pool({
        connectionString: testDatabaseUrl,
        max: 1,
        connectionTimeoutMillis: 2_000,
      });

      // Independent service instances and connection pools model separate API
      // instances sharing only PostgreSQL as their coordination mechanism.
      services = Array.from(
        { length: 4 },
        () =>
          new Argon2AdmissionService(
            new Pool({
              connectionString: testDatabaseUrl,
              max: 12,
              connectionTimeoutMillis: 2_000,
              statement_timeout: 2_000,
            }),
          ),
      );

      await probe.query('SELECT 1');
    }, 20_000);

    afterAll(async () => {
      await Promise.all(services.map((service) => service.onModuleDestroy()));
      if (probe) await probe.end();
    });

    async function readSlotCounts(): Promise<AdmissionSlotCounts> {
      if (!probe) throw new Error('Integration setup did not run.');

      const result = await probe.query<AdmissionSlotCounts>(
        `SELECT
           COUNT(*) FILTER (
             WHERE lock_key = ANY($1::bigint[])
           )::int AS active,
           COUNT(*) FILTER (
             WHERE lock_key = ANY($2::bigint[])
           )::int AS queued
         FROM (
           SELECT ((classid::bigint << 32) | objid::bigint) AS lock_key
           FROM pg_locks
           WHERE locktype = 'advisory'
             AND granted
             AND objsubid = 1
         ) AS advisory_locks
         WHERE lock_key = ANY($3::bigint[])`,
        [activeLockKeys, queueLockKeys, allLockKeys],
      );

      return result.rows[0] ?? { active: 0, queued: 0 };
    }

    async function waitForSlotCounts(
      expectedActive: number,
      expectedQueued: number,
      timeoutMs = 10_000,
    ): Promise<AdmissionSlotCounts> {
      const deadline = Date.now() + timeoutMs;
      let counts: AdmissionSlotCounts = { active: 0, queued: 0 };

      while (Date.now() < deadline) {
        counts = await readSlotCounts();
        if (
          counts.active === expectedActive &&
          counts.queued === expectedQueued
        ) {
          return counts;
        }
        await new Promise((resolve) => setTimeout(resolve, 25));
      }

      throw new Error(
        `Timed out: active=${counts.active}, queued=${counts.queued}`,
      );
    }

    it('enforces global active and queue slots across independent instances', async () => {
      if (services.length !== 4) {
        throw new Error('Integration setup did not create four instances.');
      }

      let activeOperations = 0;
      let maximumActiveOperations = 0;
      let releaseOperations!: () => void;
      const holdOperations = new Promise<void>((resolve) => {
        releaseOperations = resolve;
      });

      const pending = Array.from({ length: 12 }, (_, index) =>
        services[index % 3].run(async () => {
          activeOperations += 1;
          maximumActiveOperations = Math.max(
            maximumActiveOperations,
            activeOperations,
          );

          await holdOperations;
          activeOperations -= 1;
          return index;
        }),
      );

      try {
        const counts = await waitForSlotCounts(4, 8);

        expect(counts).toEqual({ active: 4, queued: 8 });
        expect(activeOperations).toBe(4);
        expect(maximumActiveOperations).toBe(4);

        await expect(
          services[3].run(async () => 'must-not-run'),
        ).rejects.toBeInstanceOf(Argon2AdmissionUnavailableError);
      } finally {
        releaseOperations();
        await Promise.allSettled(pending);
      }

      await expect(Promise.all(pending)).resolves.toHaveLength(12);
      await expect(waitForSlotCounts(0, 0)).resolves.toEqual({
        active: 0,
        queued: 0,
      });
      expect(activeOperations).toBe(0);
      expect(maximumActiveOperations).toBeLessThanOrEqual(4);
    }, 20_000);

    it('rejects a queued request when the two-second admission deadline expires', async () => {
      let releaseOperations!: () => void;
      const holdOperations = new Promise<void>((resolve) => {
        releaseOperations = resolve;
      });

      const active = Array.from({ length: 4 }, () =>
        services[0].run(async () => {
          await holdOperations;
        }),
      );

      try {
        const counts = await waitForSlotCounts(4, 0);
        expect(counts).toEqual({ active: 4, queued: 0 });

        const startedAt = Date.now();
        await expect(
          services[1].run(async () => 'must-not-run'),
        ).rejects.toBeInstanceOf(Argon2AdmissionUnavailableError);
        const elapsedMs = Date.now() - startedAt;

        expect(await readSlotCounts()).toEqual({ active: 4, queued: 0 });
        expect(elapsedMs).toBeGreaterThanOrEqual(1_900);
        expect(elapsedMs).toBeLessThan(3_000);
      } finally {
        releaseOperations();
        await Promise.allSettled(active);
      }
    }, 15_000);
  },
);
