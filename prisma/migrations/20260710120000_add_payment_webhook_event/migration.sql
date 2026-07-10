-- Operational audit trail for inbound Flutterwave webhook deliveries.
-- Non-destructive: a new standalone table with no foreign keys. Stores only safe
-- metadata (tx_ref, provider txn id, payload status, outcome, note) — never the
-- secret hash, customer PII or the full payload.
CREATE TABLE "PaymentWebhookEvent" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "provider" "PaymentProvider" NOT NULL DEFAULT 'FLUTTERWAVE',
    "txRef" TEXT,
    "providerTransactionId" TEXT,
    "payloadStatus" TEXT,
    "outcome" TEXT NOT NULL,
    "note" TEXT,

    CONSTRAINT "PaymentWebhookEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PaymentWebhookEvent_createdAt_idx" ON "PaymentWebhookEvent"("createdAt");

-- CreateIndex
CREATE INDEX "PaymentWebhookEvent_txRef_idx" ON "PaymentWebhookEvent"("txRef");
