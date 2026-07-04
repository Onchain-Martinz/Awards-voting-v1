// Centralized env access. Values are read lazily so the app can build without
// secrets present; runtime helpers throw clear errors only when a secret is
// actually needed (e.g. during a payment).
//
// Database env contract (read by Prisma via prisma/schema.prisma, not here):
//   DATABASE_URL — POOLED Neon URL ("-pooler" in host). The app RUNTIME uses
//     this; it is the only DB var the deployed app needs.
//   DIRECT_URL   — DIRECT/unpooled Neon URL (no "-pooler"). Prisma CLI uses this
//     for migrate/seed only; the running app never reads it.
// The DB must be migrated + seeded before first request — see `npm run db:init`
// and the README "Database & deployment (Neon + Hostinger)" section.

export const APP_BASE_URL = (
  process.env.APP_BASE_URL ?? "http://localhost:3000"
).replace(/\/$/, "");

export const FLW_CURRENCY = process.env.FLW_CURRENCY ?? "NGN";

// Flutterwave API base. Overridable so the payment flow can be pointed at a
// local mock during hardening tests, or a different environment if needed.
// Defaults to the live v3 API. No trailing slash.
export const FLW_BASE_URL = (
  process.env.FLW_BASE_URL ?? "https://api.flutterwave.com/v3"
).replace(/\/$/, "");

/**
 * Returns a required env var or throws a descriptive error. Use this inside
 * request handlers / actions, never at module top-level.
 */
export function requireEnv(key: string): string {
  const value = process.env[key];
  if (!value || value.trim() === "") {
    throw new Error(
      `Missing required environment variable: ${key}. Add it to your .env file.`,
    );
  }
  return value;
}

/**
 * Session signing secret. Falls back to a clearly-marked dev secret when unset
 * so local development is not blocked. In production a real SESSION_SECRET must
 * be provided.
 */
export function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (secret && secret.trim() !== "") return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET must be set in production.");
  }
  return "dev-insecure-session-secret-change-me";
}
