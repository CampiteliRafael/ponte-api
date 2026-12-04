CREATE TYPE "ProposalStatus" AS ENUM (
  'PENDING',
  'ACCEPTED',
  'REJECTED',
  'WITHDRAWN',
  'CANCELLED',
  'EXPIRED'
);

CREATE TYPE "ContractStatus" AS ENUM (
  'AWAITING_INITIAL_PAYMENT',
  'IN_PROGRESS',
  'COMPLETED',
  'AWAITING_FINAL_PAYMENT',
  'PAID',
  'CANCELLED'
);

CREATE TABLE "proposals" (
  "id" UUID NOT NULL,
  "service_request_id" UUID NOT NULL,
  "provider_id" UUID NOT NULL,
  "amount_cents" INTEGER NOT NULL,
  "description" VARCHAR(5000) NOT NULL,
  "estimated_completion_at" TIMESTAMPTZ(3) NOT NULL,
  "notes" VARCHAR(1000),
  "status" "ProposalStatus" NOT NULL DEFAULT 'PENDING',
  "version" INTEGER NOT NULL DEFAULT 1,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "proposals_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "proposals_amount_positive_check" CHECK ("amount_cents" > 0),
  CONSTRAINT "proposals_version_positive_check" CHECK ("version" > 0),
  CONSTRAINT "proposals_service_request_id_fkey"
    FOREIGN KEY ("service_request_id") REFERENCES "service_requests"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "proposals_provider_id_fkey"
    FOREIGN KEY ("provider_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "proposal_versions" (
  "id" UUID NOT NULL,
  "proposal_id" UUID NOT NULL,
  "version_number" INTEGER NOT NULL,
  "amount_cents" INTEGER NOT NULL,
  "description" VARCHAR(5000) NOT NULL,
  "estimated_completion_at" TIMESTAMPTZ(3) NOT NULL,
  "notes" VARCHAR(1000),
  "changed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "proposal_versions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "proposal_versions_amount_positive_check" CHECK ("amount_cents" > 0),
  CONSTRAINT "proposal_versions_version_positive_check" CHECK ("version_number" > 0),
  CONSTRAINT "proposal_versions_proposal_id_fkey"
    FOREIGN KEY ("proposal_id") REFERENCES "proposals"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "contracts" (
  "id" UUID NOT NULL,
  "service_request_id" UUID NOT NULL,
  "proposal_id" UUID NOT NULL,
  "client_id" UUID NOT NULL,
  "provider_id" UUID NOT NULL,
  "total_amount_cents" INTEGER NOT NULL,
  "status" "ContractStatus" NOT NULL DEFAULT 'AWAITING_INITIAL_PAYMENT',
  "accepted_at" TIMESTAMPTZ(3) NOT NULL,
  "initial_payment_due_at" TIMESTAMPTZ(3) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "contracts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "contracts_total_amount_positive_check" CHECK ("total_amount_cents" > 0),
  CONSTRAINT "contracts_initial_payment_deadline_check"
    CHECK ("initial_payment_due_at" > "accepted_at"),
  CONSTRAINT "contracts_proposal_id_key" UNIQUE ("proposal_id"),
  CONSTRAINT "contracts_service_request_id_fkey"
    FOREIGN KEY ("service_request_id") REFERENCES "service_requests"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "contracts_proposal_id_fkey"
    FOREIGN KEY ("proposal_id") REFERENCES "proposals"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "contracts_client_id_fkey"
    FOREIGN KEY ("client_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "contracts_provider_id_fkey"
    FOREIGN KEY ("provider_id") REFERENCES "users"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "proposals_one_active_per_provider_request_idx"
  ON "proposals"("service_request_id", "provider_id")
  WHERE "status" IN ('PENDING', 'ACCEPTED');

CREATE INDEX "proposals_request_status_created_idx"
  ON "proposals"("service_request_id", "status", "created_at");
CREATE INDEX "proposals_provider_created_idx"
  ON "proposals"("provider_id", "created_at");
CREATE UNIQUE INDEX "proposal_versions_proposal_version_key"
  ON "proposal_versions"("proposal_id", "version_number");
CREATE INDEX "proposal_versions_proposal_changed_idx"
  ON "proposal_versions"("proposal_id", "changed_at");
CREATE UNIQUE INDEX "contracts_one_non_cancelled_per_request_idx"
  ON "contracts"("service_request_id")
  WHERE "status" <> 'CANCELLED';
CREATE INDEX "contracts_service_request_created_idx"
  ON "contracts"("service_request_id", "created_at");
CREATE INDEX "contracts_client_status_created_idx"
  ON "contracts"("client_id", "status", "created_at");
CREATE INDEX "contracts_provider_status_created_idx"
  ON "contracts"("provider_id", "status", "created_at");
CREATE INDEX "contracts_initial_payment_due_status_idx"
  ON "contracts"("initial_payment_due_at", "status");
