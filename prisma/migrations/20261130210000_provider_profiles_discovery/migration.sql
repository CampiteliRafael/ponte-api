ALTER TABLE "provider_profiles"
  ADD COLUMN "is_active" BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TYPE "ProviderProfileAuditAction" AS ENUM (
  'PROFILE_UPDATED',
  'PROFILE_DEACTIVATED',
  'PROFILE_ACTIVATED'
);

CREATE TABLE "provider_profile_audits" (
  "id" UUID NOT NULL,
  "provider_profile_id" UUID NOT NULL,
  "action" "ProviderProfileAuditAction" NOT NULL,
  "occurred_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "provider_profile_audits_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "provider_profile_audits_profile_fkey"
    FOREIGN KEY ("provider_profile_id") REFERENCES "provider_profiles"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "provider_profile_audits_profile_occurred_idx"
  ON "provider_profile_audits"("provider_profile_id", "occurred_at");
CREATE INDEX "provider_profiles_public_search_idx"
  ON "provider_profiles"("is_active", "city", "state");
