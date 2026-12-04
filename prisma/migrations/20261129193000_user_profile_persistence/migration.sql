CREATE TYPE "UserRole" AS ENUM ('CLIENT', 'PROVIDER', 'ADMIN', 'SUPER_ADMIN');

CREATE TYPE "ServiceCategory" AS ENUM (
  'TECHNOLOGY',
  'HOME_REPAIRS',
  'CLEANING_MAINTENANCE',
  'DESIGN_COMMUNICATION',
  'LESSONS_CONSULTING',
  'OTHER'
);

CREATE TYPE "ServiceMode" AS ENUM ('IN_PERSON', 'REMOTE');

CREATE TABLE "users" (
  "id" UUID NOT NULL,
  "full_name" TEXT NOT NULL,
  "email" VARCHAR(320) NOT NULL,
  "email_normalized" VARCHAR(320) NOT NULL,
  "password_hash" TEXT NOT NULL,
  "role" "UserRole" NOT NULL,
  "email_verified_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "client_profiles" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "phone" VARCHAR(32),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "client_profiles_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "provider_profiles" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "professional_name" TEXT NOT NULL,
  "services_description" TEXT NOT NULL,
  "phone" VARCHAR(32),
  "city" TEXT,
  "state" TEXT,
  "service_categories" "ServiceCategory"[] NOT NULL DEFAULT ARRAY[]::"ServiceCategory"[],
  "service_modes" "ServiceMode"[] NOT NULL DEFAULT ARRAY[]::"ServiceMode"[],
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "provider_profiles_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "users_email_normalized_key" ON "users"("email_normalized");
CREATE INDEX "users_role_created_at_idx" ON "users"("role", "created_at");
CREATE UNIQUE INDEX "client_profiles_user_id_key" ON "client_profiles"("user_id");
CREATE UNIQUE INDEX "provider_profiles_user_id_key" ON "provider_profiles"("user_id");
CREATE INDEX "provider_profiles_city_state_idx" ON "provider_profiles"("city", "state");

ALTER TABLE "client_profiles"
  ADD CONSTRAINT "client_profiles_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "provider_profiles"
  ADD CONSTRAINT "provider_profiles_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
