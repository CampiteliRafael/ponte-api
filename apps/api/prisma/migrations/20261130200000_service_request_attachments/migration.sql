CREATE TABLE "service_request_attachments" (
  "id" UUID NOT NULL,
  "service_request_id" UUID NOT NULL,
  "original_name" VARCHAR(255) NOT NULL,
  "mime_type" VARCHAR(100) NOT NULL,
  "size_bytes" INTEGER NOT NULL,
  "content" BYTEA NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "service_request_attachments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "service_request_attachments_size_positive_check"
    CHECK ("size_bytes" > 0 AND "size_bytes" <= 5242880),
  CONSTRAINT "service_request_attachments_request_id_fkey"
    FOREIGN KEY ("service_request_id") REFERENCES "service_requests"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "service_request_attachments_request_created_idx"
  ON "service_request_attachments"("service_request_id", "created_at");
