CREATE TYPE "AccountStatus" AS ENUM ('ACTIVE', 'ADMIN_BLOCKED', 'DEACTIVATED');

ALTER TABLE "users"
  ADD COLUMN "status" "AccountStatus" NOT NULL DEFAULT 'ACTIVE';

CREATE INDEX "users_status_role_idx" ON "users"("status", "role");
