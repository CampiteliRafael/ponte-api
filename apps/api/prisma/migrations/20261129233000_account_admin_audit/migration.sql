CREATE TYPE "AccountAdminAuditAction" AS ENUM ('ADMIN_BLOCK', 'ADMIN_UNBLOCK');

CREATE TABLE "account_admin_audits" (
  "id" UUID NOT NULL,
  "actor_id" UUID NOT NULL,
  "target_user_id" UUID NOT NULL,
  "action" "AccountAdminAuditAction" NOT NULL,
  "reason" VARCHAR(1000) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "account_admin_audits_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "account_admin_audits_reason_check"
    CHECK (length(trim("reason")) > 0)
);

CREATE INDEX "account_admin_audits_target_user_id_created_at_idx"
  ON "account_admin_audits"("target_user_id", "created_at");
CREATE INDEX "account_admin_audits_actor_id_created_at_idx"
  ON "account_admin_audits"("actor_id", "created_at");
CREATE INDEX "account_admin_audits_created_at_idx"
  ON "account_admin_audits"("created_at");

ALTER TABLE "account_admin_audits"
  ADD CONSTRAINT "account_admin_audits_actor_id_fkey"
  FOREIGN KEY ("actor_id") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "account_admin_audits"
  ADD CONSTRAINT "account_admin_audits_target_user_id_fkey"
  FOREIGN KEY ("target_user_id") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
