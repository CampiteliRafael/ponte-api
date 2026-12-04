CREATE TYPE "SessionRevocationReason" AS ENUM (
  'LOGOUT',
  'PASSWORD_CHANGED',
  'PASSWORD_RESET',
  'EMAIL_CHANGED',
  'ADMIN_BLOCK',
  'ACCOUNT_DEACTIVATED',
  'SESSION_EXPIRED',
  'OTHER_SESSIONS_CLOSED'
);

CREATE TYPE "AuthIdentifierType" AS ENUM ('ACCOUNT', 'IP');
CREATE TYPE "AuthAttemptOutcome" AS ENUM ('INVALID_CREDENTIALS', 'SUCCESS');

CREATE TYPE "SecurityAlertType" AS ENUM (
  'FAILED_LOGIN_5_IN_5_MINUTES',
  'FAILED_LOGIN_10_IN_15_MINUTES'
);

CREATE TYPE "SecurityAlertPriority" AS ENUM ('STANDARD', 'HIGH');

CREATE TABLE "sessions" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "token_hash" CHAR(64) NOT NULL,
  "csrf_token_hash" CHAR(64) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "last_seen_at" TIMESTAMPTZ(3) NOT NULL,
  "idle_expires_at" TIMESTAMPTZ(3) NOT NULL,
  "absolute_expires_at" TIMESTAMPTZ(3) NOT NULL,
  "revoked_at" TIMESTAMPTZ(3),
  "revocation_reason" "SessionRevocationReason",
  CONSTRAINT "sessions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "sessions_expiration_order_check"
    CHECK ("last_seen_at" <= "idle_expires_at"
      AND "idle_expires_at" <= "absolute_expires_at"
      AND "created_at" < "absolute_expires_at"),
  CONSTRAINT "sessions_revocation_consistency_check"
    CHECK (("revoked_at" IS NULL AND "revocation_reason" IS NULL)
      OR ("revoked_at" IS NOT NULL AND "revocation_reason" IS NOT NULL))
);

CREATE TABLE "auth_attempt_states" (
  "id" UUID NOT NULL,
  "identifier_type" "AuthIdentifierType" NOT NULL,
  "identifier_version" VARCHAR(32) NOT NULL,
  "identifier_digest" CHAR(64) NOT NULL,
  "progression_level" INTEGER NOT NULL DEFAULT 0,
  "last_failure_at" TIMESTAMPTZ(3),
  "penalty_until" TIMESTAMPTZ(3),
  "delay_failure_count" INTEGER NOT NULL DEFAULT 0,
  "delay_last_failure_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "auth_attempt_states_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "auth_attempt_states_digest_check"
    CHECK ("identifier_digest" ~ '^[0-9a-f]{64}$'),
  CONSTRAINT "auth_attempt_states_version_check"
    CHECK (length(trim("identifier_version")) > 0),
  CONSTRAINT "auth_attempt_states_progression_check"
    CHECK ("progression_level" >= 0 AND "delay_failure_count" >= 0)
);

CREATE TABLE "auth_attempt_events" (
  "id" UUID NOT NULL,
  "attempt_id" UUID NOT NULL,
  "state_id" UUID NOT NULL,
  "outcome" "AuthAttemptOutcome" NOT NULL,
  "occurred_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "auth_attempt_events_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "security_alerts" (
  "id" UUID NOT NULL,
  "identifier_type" "AuthIdentifierType" NOT NULL,
  "identifier_version" VARCHAR(32) NOT NULL,
  "identifier_digest" CHAR(64) NOT NULL,
  "alert_type" "SecurityAlertType" NOT NULL,
  "priority" "SecurityAlertPriority" NOT NULL,
  "trigger_event_id" UUID NOT NULL,
  "window_started_at" TIMESTAMPTZ(3) NOT NULL,
  "window_ended_at" TIMESTAMPTZ(3) NOT NULL,
  "failed_attempt_count" INTEGER NOT NULL,
  "triggered_at" TIMESTAMPTZ(3) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "security_alerts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "security_alerts_digest_check"
    CHECK ("identifier_digest" ~ '^[0-9a-f]{64}$'),
  CONSTRAINT "security_alerts_version_check"
    CHECK (length(trim("identifier_version")) > 0),
  CONSTRAINT "security_alerts_window_check"
    CHECK ("window_started_at" <= "window_ended_at"
      AND "window_ended_at" <= "triggered_at"),
  CONSTRAINT "security_alerts_count_check"
    CHECK (
      ("alert_type" = 'FAILED_LOGIN_5_IN_5_MINUTES'
        AND "priority" = 'STANDARD' AND "failed_attempt_count" >= 5)
      OR
      ("alert_type" = 'FAILED_LOGIN_10_IN_15_MINUTES'
        AND "priority" = 'HIGH' AND "failed_attempt_count" >= 10)
    )
);

CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");
CREATE INDEX "sessions_user_id_revoked_at_idx"
  ON "sessions"("user_id", "revoked_at");
CREATE INDEX "sessions_idle_expires_at_idx"
  ON "sessions"("idle_expires_at");
CREATE INDEX "sessions_absolute_expires_at_idx"
  ON "sessions"("absolute_expires_at");
CREATE INDEX "sessions_revoked_at_idx" ON "sessions"("revoked_at");

CREATE UNIQUE INDEX "auth_attempt_states_identifier_type_identifier_version_identifier_digest_key"
  ON "auth_attempt_states"("identifier_type", "identifier_version", "identifier_digest");
CREATE INDEX "auth_attempt_states_last_failure_at_idx"
  ON "auth_attempt_states"("last_failure_at");
CREATE INDEX "auth_attempt_states_penalty_until_idx"
  ON "auth_attempt_states"("penalty_until");
CREATE INDEX "auth_attempt_states_identifier_version_idx"
  ON "auth_attempt_states"("identifier_version");

CREATE UNIQUE INDEX "auth_attempt_events_attempt_id_state_id_key"
  ON "auth_attempt_events"("attempt_id", "state_id");
CREATE INDEX "auth_attempt_events_state_id_occurred_at_idx"
  ON "auth_attempt_events"("state_id", "occurred_at");
CREATE INDEX "auth_attempt_events_occurred_at_idx"
  ON "auth_attempt_events"("occurred_at");

CREATE UNIQUE INDEX "security_alerts_trigger_event_id_alert_type_key"
  ON "security_alerts"("trigger_event_id", "alert_type");
CREATE INDEX "security_alerts_triggered_at_idx"
  ON "security_alerts"("triggered_at");
CREATE INDEX "security_alerts_identifier_type_identifier_version_identifier_digest_triggered_at_idx"
  ON "security_alerts"(
    "identifier_type",
    "identifier_version",
    "identifier_digest",
    "triggered_at"
  );

ALTER TABLE "sessions"
  ADD CONSTRAINT "sessions_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

