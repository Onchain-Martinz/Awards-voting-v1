import "server-only";
import { randomBytes } from "crypto";

/**
 * Generates a unique payment reference used as the Flutterwave tx_ref and our
 * idempotency key. Prefixed for easy identification in dashboards.
 */
export function generatePaymentReference(): string {
  return `AWV-${Date.now().toString(36)}-${randomBytes(6).toString("hex")}`;
}
