import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

const DAY_MS = 24 * 60 * 60_000;
const DEFAULT_BATCH_SIZE = 500;
const MAX_BATCH_SIZE = 1_000;

export interface AuthRetentionCleanupResult {
  sessions: number;
  sessionAuditEvents: number;
  accountAdminAudits: number;
  emailVerificationTokens: number;
  securityAlerts: number;
  authAttemptEvents: number;
  authAttemptStates: number;
}

@Injectable()
export class AuthRetentionService {
  constructor(private readonly prisma: PrismaService) {}

  async cleanupExpiredRecords(
    now = new Date(),
    batchSize = DEFAULT_BATCH_SIZE,
  ): Promise<AuthRetentionCleanupResult> {
    if (
      !(now instanceof Date) ||
      !Number.isFinite(now.getTime()) ||
      !Number.isInteger(batchSize) ||
      batchSize < 1 ||
      batchSize > MAX_BATCH_SIZE
    ) {
      throw new TypeError('Valid cleanup time and batch size are required.');
    }

    const sessionCutoff = new Date(now.getTime() - 30 * DAY_MS);
    const tokenCutoff = new Date(now.getTime() - 7 * DAY_MS);
    const eventCutoff = new Date(now.getTime() - 90 * DAY_MS);
    const auditCutoff = new Date(now.getTime() - 180 * DAY_MS);
    const stateCutoff = new Date(now.getTime() - 48 * 60 * 60_000);

    return this.prisma.$transaction(async (transaction) => {
      const sessions = await transaction.$executeRaw`
        WITH candidates AS (
          SELECT "id"
          FROM "sessions"
          WHERE
            ("revoked_at" IS NOT NULL AND "revoked_at" <= ${sessionCutoff})
            OR (
              "revoked_at" IS NULL
              AND LEAST("idle_expires_at", "absolute_expires_at")
                <= ${sessionCutoff}
            )
          ORDER BY COALESCE(
            "revoked_at",
            LEAST("idle_expires_at", "absolute_expires_at")
          ), "id"
          LIMIT ${batchSize}
          FOR UPDATE SKIP LOCKED
        )
        DELETE FROM "sessions" AS target
        USING candidates
        WHERE target."id" = candidates."id"
      `;

      const sessionAuditEvents = await transaction.$executeRaw`
        WITH candidates AS (
          SELECT "id"
          FROM "session_audit_events"
          WHERE "occurred_at" <= ${auditCutoff}
          ORDER BY "occurred_at", "id"
          LIMIT ${batchSize}
          FOR UPDATE SKIP LOCKED
        )
        DELETE FROM "session_audit_events" AS target
        USING candidates
        WHERE target."id" = candidates."id"
      `;

      const accountAdminAudits = await transaction.$executeRaw`
        WITH candidates AS (
          SELECT "id"
          FROM "account_admin_audits"
          WHERE "created_at" <= ${auditCutoff}
          ORDER BY "created_at", "id"
          LIMIT ${batchSize}
          FOR UPDATE SKIP LOCKED
        )
        DELETE FROM "account_admin_audits" AS target
        USING candidates
        WHERE target."id" = candidates."id"
      `;

      const emailVerificationTokens = await transaction.$executeRaw`
        WITH candidates AS (
          SELECT "id"
          FROM "email_verification_tokens"
          WHERE
            ("used_at" IS NOT NULL AND "used_at" <= ${tokenCutoff})
            OR (
              "invalidated_at" IS NOT NULL
              AND "invalidated_at" <= ${tokenCutoff}
            )
            OR "expires_at" <= ${tokenCutoff}
          ORDER BY "expires_at", "id"
          LIMIT ${batchSize}
          FOR UPDATE SKIP LOCKED
        )
        DELETE FROM "email_verification_tokens" AS target
        USING candidates
        WHERE target."id" = candidates."id"
      `;

      const securityAlerts = await transaction.$executeRaw`
        WITH candidates AS (
          SELECT "id"
          FROM "security_alerts"
          WHERE "triggered_at" <= ${auditCutoff}
          ORDER BY "triggered_at", "id"
          LIMIT ${batchSize}
          FOR UPDATE SKIP LOCKED
        )
        DELETE FROM "security_alerts" AS target
        USING candidates
        WHERE target."id" = candidates."id"
      `;

      const authAttemptEvents = await transaction.$executeRaw`
        WITH candidates AS (
          SELECT "id"
          FROM "auth_attempt_events"
          WHERE "occurred_at" <= ${eventCutoff}
          ORDER BY "occurred_at", "id"
          LIMIT ${batchSize}
          FOR UPDATE SKIP LOCKED
        )
        DELETE FROM "auth_attempt_events" AS target
        USING candidates
        WHERE target."id" = candidates."id"
      `;

      const authAttemptStates = await transaction.$executeRaw`
        WITH candidates AS (
          SELECT "id"
          FROM "auth_attempt_states"
          WHERE
            ("penalty_until" IS NULL OR "penalty_until" <= ${now})
            AND COALESCE("last_failure_at", "created_at") <= ${stateCutoff}
          ORDER BY COALESCE("last_failure_at", "created_at"), "id"
          LIMIT ${batchSize}
          FOR UPDATE SKIP LOCKED
        )
        DELETE FROM "auth_attempt_states" AS target
        USING candidates
        WHERE target."id" = candidates."id"
      `;

      return {
        sessions,
        sessionAuditEvents,
        accountAdminAudits,
        emailVerificationTokens,
        securityAlerts,
        authAttemptEvents,
        authAttemptStates,
      };
    });
  }
}
