ALTER TABLE "users"
ADD COLUMN "password_change_required" BOOLEAN NOT NULL DEFAULT false;

ALTER TYPE "AccountAdminAuditAction" ADD VALUE 'ADMIN_CREATE';
ALTER TYPE "AccountAdminAuditAction" ADD VALUE 'ADMIN_UPDATE';
ALTER TYPE "AccountAdminAuditAction" ADD VALUE 'ADMIN_DEACTIVATE';
ALTER TYPE "AccountAdminAuditAction" ADD VALUE 'ADMIN_REACTIVATE';
ALTER TYPE "AccountAdminAuditAction" ADD VALUE 'ADMIN_BLOCK_REVIEW_REQUEST';
ALTER TYPE "AccountAdminAuditAction" ADD VALUE 'ADMIN_BLOCK_REVIEW_DECISION';

CREATE TYPE "AccountBlockReviewDecision" AS ENUM (
  'MAINTAIN_BLOCK',
  'MODIFY_BLOCK',
  'REVOKE_BLOCK'
);

CREATE TABLE "account_block_reviews" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "reviewed_by_id" UUID,
  "request_reason" VARCHAR(1000) NOT NULL,
  "decision" "AccountBlockReviewDecision",
  "decision_reason" VARCHAR(1000),
  "review_token_hash" CHAR(64) NOT NULL,
  "requested_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewed_at" TIMESTAMPTZ(3),
  CONSTRAINT "account_block_reviews_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "account_block_reviews_reason_check"
    CHECK (length(trim("request_reason")) > 0),
  CONSTRAINT "account_block_reviews_decision_reason_check"
    CHECK ("decision_reason" IS NULL OR length(trim("decision_reason")) > 0),
  CONSTRAINT "account_block_reviews_state_check"
    CHECK (
      ("decision" IS NULL AND "decision_reason" IS NULL AND "reviewed_by_id" IS NULL AND "reviewed_at" IS NULL)
      OR
      ("decision" IS NOT NULL AND "decision_reason" IS NOT NULL AND "reviewed_by_id" IS NOT NULL AND "reviewed_at" IS NOT NULL)
    )
);

CREATE UNIQUE INDEX "account_block_reviews_review_token_hash_key"
  ON "account_block_reviews"("review_token_hash");
CREATE INDEX "account_block_reviews_user_id_requested_at_idx"
  ON "account_block_reviews"("user_id", "requested_at");
CREATE INDEX "account_block_reviews_decision_requested_at_idx"
  ON "account_block_reviews"("decision", "requested_at");

ALTER TABLE "account_block_reviews"
  ADD CONSTRAINT "account_block_reviews_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "account_block_reviews"
  ADD CONSTRAINT "account_block_reviews_reviewed_by_id_fkey"
  FOREIGN KEY ("reviewed_by_id") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
