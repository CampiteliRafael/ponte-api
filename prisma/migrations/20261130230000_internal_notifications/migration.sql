CREATE TYPE "NotificationType" AS ENUM (
  'PROPOSAL_RECEIVED',
  'PROPOSAL_ACCEPTED',
  'PROPOSAL_REJECTED',
  'PAYMENT_CONFIRMED',
  'PAYMENT_FAILED',
  'SERVICE_COMPLETED',
  'FINAL_PAYMENT_OVERDUE'
);

CREATE TABLE "notifications" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "type" "NotificationType" NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "message" VARCHAR(1000) NOT NULL,
  "resource_type" VARCHAR(40) NOT NULL,
  "resource_id" UUID NOT NULL,
  "event_key" VARCHAR(200) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "read_at" TIMESTAMPTZ(3),
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "notifications_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "notifications_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "notifications_event_key_key"
  ON "notifications"("event_key");
CREATE INDEX "notifications_user_created_idx"
  ON "notifications"("user_id", "created_at", "id");
CREATE INDEX "notifications_user_read_created_idx"
  ON "notifications"("user_id", "read_at", "created_at");
CREATE INDEX "notifications_expires_idx"
  ON "notifications"("expires_at");
