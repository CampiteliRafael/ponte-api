import { config as loadEnv } from 'dotenv';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaService } from '../prisma/prisma.service.js';

const envPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../../../../.env',
);
loadEnv({ path: envPath });

const developmentDatabaseUrl = process.env.DATABASE_URL;
const testDatabaseUrl = process.env.DATABASE_URL_TEST;

describe.skipIf(!testDatabaseUrl)(
  'Occurrence and cancellation persistence integration',
  () => {
    let prisma: PrismaService | undefined;
    let originalDatabaseUrl: string | undefined;

    beforeAll(() => {
      originalDatabaseUrl = process.env.DATABASE_URL;
      if (!testDatabaseUrl || !developmentDatabaseUrl) {
        throw new Error(
          'DATABASE_URL and DATABASE_URL_TEST are required for the integration test.',
        );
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
        throw new Error(
          'DATABASE_URL_TEST must point to a database separate from DATABASE_URL.',
        );
      }

      process.env.DATABASE_URL = testDatabaseUrl;
      prisma = new PrismaService();
    });

    afterAll(async () => {
      await prisma?.$disconnect();
      if (originalDatabaseUrl) {
        process.env.DATABASE_URL = originalDatabaseUrl;
      } else {
        delete process.env.DATABASE_URL;
      }
    });

    it('creates the occurrence, evidence, decision and cancellation tables', async () => {
      const rows = await prisma!.$queryRaw<Array<{ table_name: string }>>`
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name IN (
            'occurrences',
            'occurrence_messages',
            'occurrence_attachments',
            'occurrence_decisions',
            'occurrence_audit_events',
            'occurrence_recusals',
            'occurrence_deadline_reminders',
            'contract_cancellations',
            'contract_refunds'
          )
      `;

      expect(rows.map((row) => row.table_name).sort()).toEqual(
        [
          'contract_cancellations',
          'contract_refunds',
          'occurrence_audit_events',
          'occurrence_attachments',
          'occurrence_deadline_reminders',
          'occurrence_decisions',
          'occurrence_messages',
          'occurrence_recusals',
          'occurrences',
        ].sort(),
      );
    });

    it('creates the approved occurrence and cancellation enum states', async () => {
      const rows = await prisma!.$queryRaw<
        Array<{ enum_name: string; enum_value: string }>
      >`
        SELECT t.typname AS enum_name, e.enumlabel AS enum_value
        FROM pg_type t
        JOIN pg_enum e ON e.enumtypid = t.oid
        WHERE t.typname IN (
          'OccurrenceStatus',
          'OccurrenceDecisionResult',
          'OccurrenceDecisionKind',
          'OccurrenceAuditAction',
          'OccurrenceReminderKind',
          'ContractRefundStatus',
          'ContractCancellationKind',
          'ContractCancellationStatus'
        )
      `;

      expect(rows).toEqual(
        expect.arrayContaining([
          { enum_name: 'OccurrenceStatus', enum_value: 'OPEN' },
          { enum_name: 'OccurrenceStatus', enum_value: 'CLOSED' },
          { enum_name: 'OccurrenceStatus', enum_value: 'REVIEW_PENDING' },
          {
            enum_name: 'OccurrenceDecisionResult',
            enum_value: 'PROCEDENT',
          },
          {
            enum_name: 'ContractCancellationStatus',
            enum_value: 'PENDING_OTHER_PARTY',
          },
          {
            enum_name: 'ContractCancellationStatus',
            enum_value: 'EFFECTIVE',
          },
          {
            enum_name: 'ContractRefundStatus',
            enum_value: 'STAGING_SIMULATED',
          },
        ]),
      );
    });
  },
);
