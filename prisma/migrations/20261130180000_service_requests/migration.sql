CREATE TYPE "ServiceRequestStatus" AS ENUM (
  'OPEN',
  'CONTRACTED',
  'CANCELLED',
  'EXPIRED'
);

CREATE TABLE "service_requests" (
  "id" UUID NOT NULL,
  "client_id" UUID NOT NULL,
  "title" VARCHAR(120) NOT NULL,
  "description" VARCHAR(5000) NOT NULL,
  "category" "ServiceCategory" NOT NULL,
  "mode" "ServiceMode" NOT NULL,
  "city" VARCHAR(120),
  "state" VARCHAR(80),
  "desired_execution_at" TIMESTAMPTZ(3) NOT NULL,
  "status" "ServiceRequestStatus" NOT NULL DEFAULT 'OPEN',
  "published_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  "cancelled_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "service_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "service_requests_client_id_fkey"
    FOREIGN KEY ("client_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "service_requests_expiration_after_publish_check"
    CHECK ("expires_at" > "published_at"),
  CONSTRAINT "service_requests_in_person_location_check"
    CHECK ("mode" <> 'IN_PERSON' OR (
      "city" IS NOT NULL AND length(btrim("city")) > 0
      AND "state" IS NOT NULL AND length(btrim("state")) > 0
    ))
);

CREATE INDEX "service_requests_client_published_idx"
  ON "service_requests"("client_id", "published_at", "id");
CREATE INDEX "service_requests_status_category_published_idx"
  ON "service_requests"("status", "category", "published_at", "id");
CREATE INDEX "service_requests_status_expires_idx"
  ON "service_requests"("status", "expires_at");
CREATE INDEX "service_requests_city_state_idx"
  ON "service_requests"("city", "state");
