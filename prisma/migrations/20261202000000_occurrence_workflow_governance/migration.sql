ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'OCCURRENCE_REVIEW_REQUESTED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'OCCURRENCE_ADMIN_ASSIGNED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'OCCURRENCE_REMINDER';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'CANCELLATION_REQUESTED';

ALTER TYPE "OccurrenceStatus" ADD VALUE IF NOT EXISTS 'REVIEW_PENDING';
ALTER TYPE "ContractCancellationStatus" ADD VALUE IF NOT EXISTS 'EFFECTIVE';

CREATE TYPE "OccurrenceFindingParty" AS ENUM ('CLIENT', 'PROVIDER', 'NONE');
CREATE TYPE "OccurrenceMessageKind" AS ENUM (
  'PARTY_MESSAGE',
  'CLARIFICATION_REQUEST',
  'CLARIFICATION_RESPONSE'
);
CREATE TYPE "OccurrenceAuditAction" AS ENUM (
  'OCCURRENCE_OPENED',
  'MESSAGE_ADDED',
  'ADMIN_ASSIGNED',
  'ANALYSIS_STARTED',
  'DEADLINE_EXTENDED',
  'DECISION_ISSUED',
  'REVIEW_REQUESTED',
  'DUPLICATE_LINKED',
  'DUPLICATE_REJECTED',
  'CONTENT_RESTRICTED',
  'IMPEDIMENT_DECLARED',
  'IMPEDIMENT_RESOLVED',
  'OCCURRENCE_CLOSED',
  'OCCURRENCE_REOPENED',
  'CANCELLATION_REQUESTED',
  'CANCELLATION_EFFECTIVE',
  'CANCELLATION_CONFIRMED'
);
CREATE TYPE "OccurrenceAuditActorKind" AS ENUM ('USER', 'SYSTEM');
CREATE TYPE "OccurrenceReminderKind" AS ENUM (
  'PARTY_RESPONSE_DUE',
  'REVIEW_DUE',
  'ADMIN_START_DUE',
  'ADMIN_DECISION_DUE',
  'PARTY_RESPONSE_ESCALATION',
  'ADMIN_START_ESCALATION',
  'ADMIN_DECISION_ESCALATION',
  'CLARIFICATION_RESPONSE_DUE',
  'CLARIFICATION_RESPONSE_ESCALATION'
);
CREATE TYPE "OccurrenceDuplicateOutcome" AS ENUM ('LINKED', 'REJECTED');
CREATE TYPE "ContractRefundStatus" AS ENUM (
  'REQUESTED',
  'PROCESSING',
  'STAGING_SIMULATED',
  'CONFIRMED',
  'FAILED'
);

ALTER TABLE "occurrences"
  ADD COLUMN "assigned_admin_id" UUID,
  ADD COLUMN "assigned_at" TIMESTAMPTZ(3),
  ADD COLUMN "analysis_started_at" TIMESTAMPTZ(3),
  ADD COLUMN "admin_start_due_at" TIMESTAMPTZ(3),
  ADD COLUMN "analysis_due_at" TIMESTAMPTZ(3),
  ADD COLUMN "extension_used" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "extension_reason" TEXT,
  ADD COLUMN "review_requested_by_id" UUID,
  ADD COLUMN "review_requested_at" TIMESTAMPTZ(3),
  ADD COLUMN "review_due_at" TIMESTAMPTZ(3),
  ADD COLUMN "review_used" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "duplicate_of_id" UUID,
  ADD COLUMN "duplicate_outcome" "OccurrenceDuplicateOutcome";

ALTER TABLE "occurrences"
  ADD CONSTRAINT "occurrences_assigned_admin_id_fkey"
    FOREIGN KEY ("assigned_admin_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "occurrences_review_requested_by_id_fkey"
    FOREIGN KEY ("review_requested_by_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "occurrences_duplicate_of_id_fkey"
    FOREIGN KEY ("duplicate_of_id") REFERENCES "occurrences"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "occurrence_messages"
  ADD COLUMN "target_user_id" UUID,
  ADD COLUMN "kind" "OccurrenceMessageKind" NOT NULL DEFAULT 'PARTY_MESSAGE',
  ADD COLUMN "clarification_request_id" UUID,
  ADD COLUMN "response_due_at" TIMESTAMPTZ(3),
  ADD COLUMN "restricted_at" TIMESTAMPTZ(3),
  ADD COLUMN "restricted_by_id" UUID,
  ADD COLUMN "restriction_reason" TEXT,
  ADD CONSTRAINT "occurrence_messages_target_user_id_fkey"
    FOREIGN KEY ("target_user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "occurrence_messages_restricted_by_id_fkey"
    FOREIGN KEY ("restricted_by_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "occurrence_messages_clarification_request_id_fkey"
    FOREIGN KEY ("clarification_request_id") REFERENCES "occurrence_messages"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "occurrence_attachments"
  ADD COLUMN "restricted_at" TIMESTAMPTZ(3),
  ADD COLUMN "restricted_by_id" UUID,
  ADD COLUMN "restriction_reason" TEXT,
  ADD CONSTRAINT "occurrence_attachments_restricted_by_id_fkey"
    FOREIGN KEY ("restricted_by_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "occurrence_decisions"
  ADD COLUMN "finding_against" "OccurrenceFindingParty" NOT NULL DEFAULT 'NONE';

ALTER TABLE "contract_cancellations"
  ADD COLUMN "occurrence_id" UUID,
  ADD CONSTRAINT "contract_cancellations_occurrence_id_fkey"
    FOREIGN KEY ("occurrence_id") REFERENCES "occurrences"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "occurrence_audit_events" (
  "id" UUID NOT NULL,
  "occurrence_id" UUID NOT NULL,
  "actor_id" UUID,
  "actor_kind" "OccurrenceAuditActorKind" NOT NULL DEFAULT 'USER',
  "action" "OccurrenceAuditAction" NOT NULL,
  "reason" TEXT,
  "metadata" JSONB,
  "occurred_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "occurrence_audit_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "occurrence_audit_events_occurrence_id_fkey"
    FOREIGN KEY ("occurrence_id") REFERENCES "occurrences"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "occurrence_audit_events_actor_id_fkey"
    FOREIGN KEY ("actor_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "occurrence_recusals" (
  "id" UUID NOT NULL,
  "occurrence_id" UUID NOT NULL,
  "admin_id" UUID NOT NULL,
  "reason" TEXT NOT NULL,
  "resolved_by_id" UUID,
  "resolved_at" TIMESTAMPTZ(3),
  "resolution" TEXT,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "occurrence_recusals_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "occurrence_recusals_occurrence_admin_key" UNIQUE ("occurrence_id", "admin_id"),
  CONSTRAINT "occurrence_recusals_occurrence_id_fkey"
    FOREIGN KEY ("occurrence_id") REFERENCES "occurrences"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "occurrence_recusals_admin_id_fkey"
    FOREIGN KEY ("admin_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "occurrence_recusals_resolved_by_id_fkey"
    FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "occurrence_deadline_reminders" (
  "id" UUID NOT NULL,
  "occurrence_id" UUID NOT NULL,
  "recipient_id" UUID NOT NULL,
  "kind" "OccurrenceReminderKind" NOT NULL,
  "deadline_at" TIMESTAMPTZ(3) NOT NULL,
  "sent_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "occurrence_deadline_reminders_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "occurrence_reminders_deadline_key"
    UNIQUE ("occurrence_id", "recipient_id", "kind", "deadline_at"),
  CONSTRAINT "occurrence_deadline_reminders_occurrence_id_fkey"
    FOREIGN KEY ("occurrence_id") REFERENCES "occurrences"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "occurrence_deadline_reminders_recipient_id_fkey"
    FOREIGN KEY ("recipient_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "contract_refunds" (
  "id" UUID NOT NULL,
  "cancellation_id" UUID NOT NULL,
  "payment_id" UUID NOT NULL,
  "amount_cents" INTEGER NOT NULL,
  "status" "ContractRefundStatus" NOT NULL DEFAULT 'REQUESTED',
  "gateway_payment_id" VARCHAR(160),
  "gateway_status" VARCHAR(32),
  "environment" VARCHAR(16) NOT NULL DEFAULT 'staging',
  "simulated" BOOLEAN NOT NULL DEFAULT true,
  "requested_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completed_at" TIMESTAMPTZ(3),
  CONSTRAINT "contract_refunds_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "contract_refunds_cancellation_payment_key"
    UNIQUE ("cancellation_id", "payment_id"),
  CONSTRAINT "contract_refunds_cancellation_id_fkey"
    FOREIGN KEY ("cancellation_id") REFERENCES "contract_cancellations"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "contract_refunds_payment_id_fkey"
    FOREIGN KEY ("payment_id") REFERENCES "payments"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "occurrences_admin_status_assigned_idx"
  ON "occurrences"("assigned_admin_id", "status", "assigned_at");
CREATE INDEX "occurrences_analysis_due_status_idx"
  ON "occurrences"("analysis_due_at", "status");
CREATE INDEX "occurrences_review_due_status_idx"
  ON "occurrences"("review_due_at", "status");
CREATE INDEX "occurrences_admin_start_due_status_idx"
  ON "occurrences"("admin_start_due_at", "status");
CREATE INDEX "occurrence_messages_target_response_due_idx"
  ON "occurrence_messages"("target_user_id", "response_due_at");
CREATE INDEX "occurrence_messages_clarification_request_idx"
  ON "occurrence_messages"("clarification_request_id");
CREATE INDEX "occurrence_audits_occurrence_occurred_idx"
  ON "occurrence_audit_events"("occurrence_id", "occurred_at");
CREATE INDEX "occurrence_audits_actor_occurred_idx"
  ON "occurrence_audit_events"("actor_id", "occurred_at");
CREATE INDEX "occurrence_recusals_occurrence_created_idx"
  ON "occurrence_recusals"("occurrence_id", "created_at");
CREATE INDEX "occurrence_reminders_sent_idx"
  ON "occurrence_deadline_reminders"("sent_at");
CREATE INDEX "contract_refunds_status_requested_idx"
  ON "contract_refunds"("status", "requested_at");
