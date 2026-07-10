-- Add Flutterwave's own transaction id to VoteTransaction for reconciliation.
--
-- Non-destructive: a single nullable TEXT column. Existing rows get NULL until a
-- verification/reconciliation run learns the provider id. Stored as text (never
-- used arithmetically) so large provider ids are safe and JSON responses never
-- hit BigInt serialization.
ALTER TABLE "VoteTransaction" ADD COLUMN "providerTransactionId" TEXT;
