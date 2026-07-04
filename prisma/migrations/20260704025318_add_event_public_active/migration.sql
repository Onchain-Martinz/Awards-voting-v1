-- PASS 1: introduce the "public-active event" concept.
--
-- The app moves from "the oldest event is public" to an explicit
-- Event.isPublicActive flag. This migration is deliberately incremental and
-- NON-DESTRUCTIVE: it adds a defaulted column and backfills the existing event
-- so the public site keeps resolving to the same event it did before.
--
-- The "only one active event" invariant is enforced in the server layer
-- (setPublicActiveEvent), not by a DB partial-unique index, to avoid Prisma
-- migrate drift against existing data.

-- 1) Add the column, defaulted to false for all existing rows.
ALTER TABLE "Event" ADD COLUMN "isPublicActive" BOOLEAN NOT NULL DEFAULT false;

-- 2) Backfill: promote the oldest existing event to public-active so the public
--    experience is unchanged. No-op on an empty database.
UPDATE "Event"
SET "isPublicActive" = true
WHERE "id" = (
  SELECT "id" FROM "Event" ORDER BY "createdAt" ASC LIMIT 1
);
