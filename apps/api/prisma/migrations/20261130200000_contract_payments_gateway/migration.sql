CREATE TYPE "PaymentStage" AS ENUM ('INITIAL', 'FINAL');
CREATE TYPE "PaymentMethod" AS ENUM ('PIX', 'CARD');
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PROCESSING', 'PAID', 'FAILED', 'CANCELLED', 'EXPIRED');

ALTER TABLE "contracts"
  ADD COLUMN "completed_at" TIMESTAMPTZ(3),
  ADD COLUMN "final_payment_due_at" TIMESTAMPTZ(3),
  ADD COLUMN "final_payment_reminder_at" TIMESTAMPTZ(3);

CREATE TABLE "payments" (
  "id" UUID NOT NULL,
  "contract_id" UUID NOT NULL,
  "stage" "PaymentStage" NOT NULL,
  "amount_cents" INTEGER NOT NULL,
  "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
  "due_at" TIMESTAMPTZ(3) NOT NULL,
  "paid_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "payments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payments_paid_at_consistency_check"
    CHECK (("status" = 'PAID' AND "paid_at" IS NOT NULL) OR ("status" <> 'PAID' AND "paid_at" IS NULL)),
  CONSTRAINT "payments_contract_id_fkey"
    FOREIGN KEY ("contract_id") REFERENCES "contracts"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

INSERT INTO "payments" (
  "id",
  "contract_id",
  "stage",
  "amount_cents",
  "status",
  "due_at",
  "created_at",
  "updated_at"
)
SELECT
  gen_random_uuid(),
  "id",
  'INITIAL',
  FLOOR("total_amount_cents"::numeric / 2)::INTEGER,
  'PENDING',
  "initial_payment_due_at",
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "contracts"
WHERE "status" = 'AWAITING_INITIAL_PAYMENT'
;

CREATE TABLE "payment_attempts" (
  "id" UUID NOT NULL,
  "payment_id" UUID NOT NULL,
  "attempt_number" INTEGER NOT NULL,
  "method" "PaymentMethod" NOT NULL,
  "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
  "gateway_reference" VARCHAR(160) NOT NULL,
  "gateway_payment_id" VARCHAR(160),
  "gateway_status" VARCHAR(32),
  "environment" VARCHAR(16) NOT NULL DEFAULT 'staging',
  "simulated" BOOLEAN NOT NULL DEFAULT TRUE,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  "completed_at" TIMESTAMPTZ(3),
  CONSTRAINT "payment_attempts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payment_attempts_number_positive_check" CHECK ("attempt_number" > 0),
  CONSTRAINT "payment_attempts_environment_check" CHECK ("environment" = 'staging' AND "simulated" = TRUE),
  CONSTRAINT "payment_attempts_payment_id_fkey"
    FOREIGN KEY ("payment_id") REFERENCES "payments"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "payments_contract_stage_key" ON "payments"("contract_id", "stage");
CREATE INDEX "payments_status_due_idx" ON "payments"("status", "due_at");
CREATE UNIQUE INDEX "payment_attempts_gateway_reference_key" ON "payment_attempts"("gateway_reference");
CREATE UNIQUE INDEX "payment_attempts_payment_number_key" ON "payment_attempts"("payment_id", "attempt_number");
CREATE INDEX "payment_attempts_payment_status_idx" ON "payment_attempts"("payment_id", "status");
CREATE UNIQUE INDEX "payment_attempts_one_active_per_payment_idx"
  ON "payment_attempts"("payment_id")
  WHERE "status" IN ('PENDING', 'PROCESSING');
CREATE INDEX "contracts_final_payment_due_status_idx"
  ON "contracts"("final_payment_due_at", "status");
