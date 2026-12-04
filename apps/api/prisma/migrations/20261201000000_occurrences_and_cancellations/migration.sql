ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'OCCURRENCE_OPENED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'OCCURRENCE_RESPONSE';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'OCCURRENCE_DECISION';

CREATE TYPE "OccurrenceStatus" AS ENUM (
  'OPEN',
  'UNDER_REVIEW',
  'DECISION_ISSUED',
  'CLOSED'
);

CREATE TYPE "OccurrenceDecisionResult" AS ENUM (
  'PROCEDENT',
  'PARTIALLY_PROCEDENT',
  'UNFOUNDED',
  'INCONCLUSIVE'
);

CREATE TYPE "OccurrenceDecisionKind" AS ENUM (
  'INITIAL',
  'REVIEW'
);

CREATE TYPE "ContractCancellationKind" AS ENUM (
  'CLIENT_DESISTENCE',
  'PROVIDER_DESISTENCE',
  'CONSENSUAL',
  'OCCURRENCE_DECISION'
);

CREATE TYPE "ContractCancellationStatus" AS ENUM (
  'PENDING_OTHER_PARTY',
  'CONFIRMED',
  'REJECTED',
  'CANCELLED'
);

CREATE TABLE "occurrences" (
  "id" UUID NOT NULL,
  "contract_id" UUID NOT NULL,
  "opened_by_id" UUID NOT NULL,
  "reason" VARCHAR(120) NOT NULL,
  "description" TEXT NOT NULL,
  "status" "OccurrenceStatus" NOT NULL DEFAULT 'OPEN',
  "opened_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "party_response_due_at" TIMESTAMPTZ(3) NOT NULL,
  "decided_at" TIMESTAMPTZ(3),
  "closed_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "occurrences_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "occurrences_contract_id_fkey"
    FOREIGN KEY ("contract_id") REFERENCES "contracts"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "occurrences_opened_by_id_fkey"
    FOREIGN KEY ("opened_by_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "occurrence_messages" (
  "id" UUID NOT NULL,
  "occurrence_id" UUID NOT NULL,
  "author_id" UUID NOT NULL,
  "body" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "occurrence_messages_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "occurrence_messages_occurrence_id_fkey"
    FOREIGN KEY ("occurrence_id") REFERENCES "occurrences"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "occurrence_messages_author_id_fkey"
    FOREIGN KEY ("author_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "occurrence_attachments" (
  "id" UUID NOT NULL,
  "occurrence_id" UUID NOT NULL,
  "message_id" UUID,
  "author_id" UUID NOT NULL,
  "original_name" VARCHAR(255) NOT NULL,
  "mime_type" VARCHAR(100) NOT NULL,
  "size_bytes" INTEGER NOT NULL,
  "content" BYTEA NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "occurrence_attachments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "occurrence_attachments_occurrence_id_fkey"
    FOREIGN KEY ("occurrence_id") REFERENCES "occurrences"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "occurrence_attachments_message_id_fkey"
    FOREIGN KEY ("message_id") REFERENCES "occurrence_messages"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "occurrence_attachments_author_id_fkey"
    FOREIGN KEY ("author_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "occurrence_decisions" (
  "id" UUID NOT NULL,
  "occurrence_id" UUID NOT NULL,
  "admin_id" UUID NOT NULL,
  "kind" "OccurrenceDecisionKind" NOT NULL,
  "result" "OccurrenceDecisionResult" NOT NULL,
  "justification" TEXT NOT NULL,
  "decided_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "occurrence_decisions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "occurrence_decisions_occurrence_id_fkey"
    FOREIGN KEY ("occurrence_id") REFERENCES "occurrences"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "occurrence_decisions_admin_id_fkey"
    FOREIGN KEY ("admin_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "contract_cancellations" (
  "id" UUID NOT NULL,
  "contract_id" UUID NOT NULL,
  "initiated_by_id" UUID NOT NULL,
  "confirmed_by_id" UUID,
  "kind" "ContractCancellationKind" NOT NULL,
  "status" "ContractCancellationStatus" NOT NULL DEFAULT 'PENDING_OTHER_PARTY',
  "reason" TEXT NOT NULL,
  "refund_cents" INTEGER NOT NULL DEFAULT 0,
  "terms" TEXT NOT NULL DEFAULT '',
  "requested_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "confirmed_at" TIMESTAMPTZ(3),
  "cancelled_at" TIMESTAMPTZ(3),
  CONSTRAINT "contract_cancellations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "contract_cancellations_contract_id_fkey"
    FOREIGN KEY ("contract_id") REFERENCES "contracts"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "contract_cancellations_initiated_by_id_fkey"
    FOREIGN KEY ("initiated_by_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "contract_cancellations_confirmed_by_id_fkey"
    FOREIGN KEY ("confirmed_by_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "occurrences_contract_opened_idx"
  ON "occurrences"("contract_id", "opened_at");
CREATE INDEX "occurrences_status_opened_idx"
  ON "occurrences"("status", "opened_at");
CREATE INDEX "occurrences_response_due_status_idx"
  ON "occurrences"("party_response_due_at", "status");
CREATE INDEX "occurrence_messages_occurrence_created_idx"
  ON "occurrence_messages"("occurrence_id", "created_at");
CREATE INDEX "occurrence_attachments_occurrence_created_idx"
  ON "occurrence_attachments"("occurrence_id", "created_at");
CREATE INDEX "occurrence_attachments_message_idx"
  ON "occurrence_attachments"("message_id");
CREATE INDEX "occurrence_decisions_occurrence_decided_idx"
  ON "occurrence_decisions"("occurrence_id", "decided_at");
CREATE INDEX "contract_cancellations_contract_requested_idx"
  ON "contract_cancellations"("contract_id", "requested_at");
CREATE INDEX "contract_cancellations_status_requested_idx"
  ON "contract_cancellations"("status", "requested_at");
