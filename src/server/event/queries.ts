import "server-only";
import type { Event } from "@prisma/client";
import { prisma } from "@/lib/db";
import { defaultFieldConfigRows } from "@/server/form-fields/defaults";

/**
 * Event resolution is centralized here. The database holds MANY events, but the
 * public site behaves like a single-event product: it resolves against the one
 * event marked `isPublicActive`. Admin can hold multiple events over time and
 * choose which one is public.
 *
 * Do NOT reintroduce "find the first/oldest event" logic elsewhere — go through
 * these helpers so the active-event rule lives in one place.
 */

const DEFAULT_EVENT_TITLE = "Psychology Excellence Awards";

/* -------------------------------------------------------------------------- */
/* Public selectors                                                            */
/* -------------------------------------------------------------------------- */

/**
 * The event the public site currently shows. Returns null when no event is
 * marked public-active (e.g. a brand-new install, or admin deactivated all).
 */
export async function getActivePublicEvent(): Promise<Event | null> {
  return prisma.event.findFirst({ where: { isPublicActive: true } });
}

/**
 * Public-active event or throw. Use in server code paths where a missing public
 * event is an exceptional state rather than a rendered "not set up" screen.
 */
export async function getPublicEventOrThrow(): Promise<Event> {
  const event = await getActivePublicEvent();
  if (!event) throw new Error("No public-active event is configured.");
  return event;
}

/* -------------------------------------------------------------------------- */
/* Admin selectors                                                             */
/* -------------------------------------------------------------------------- */

/** All events for the admin events list, newest first, with rollup counts. */
export async function listEventsForAdmin() {
  return prisma.event.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      _count: { select: { categories: true, candidates: true, transactions: true } },
    },
  });
}

/** A single event by id for admin editing. */
export async function getAdminEventById(id: string): Promise<Event | null> {
  return prisma.event.findUnique({ where: { id } });
}

/**
 * Resolves the event an admin Setup/Transactions/Results screen is currently
 * editing, from an optional `?event=<id>` selection. This is the PASS 2
 * "selected event" context — deliberately SEPARATE from the public-active event.
 * Selecting an event to edit never changes which event is public.
 *
 * Falls back to the current editable event (public → newest → freshly created)
 * when no valid selection is given, so the screen always has an event to show.
 */
export async function getSelectedAdminEvent(
  eventId?: string | null,
): Promise<Event> {
  if (eventId) {
    const selected = await getAdminEventById(eventId);
    if (selected) return selected;
  }
  return getCurrentEditableEvent();
}

/**
 * The single canonical event for this launch. The product ships as a ONE-EVENT
 * system: both admin and public operate on the same event. There is no event
 * switching, creation, or publishing UI.
 *
 * Resolution: the public-active event; if none is active, promote the event that
 * already has payment history (else the oldest) and mark it active; if the DB is
 * empty, create one. This guarantees exactly one canonical event always exists.
 */
export async function getCanonicalEvent(): Promise<Event> {
  const active = await getActivePublicEvent();
  if (active) return active;

  const withHistory = await prisma.event.findFirst({
    where: { transactions: { some: {} } },
    orderBy: { createdAt: "asc" },
  });
  const chosen =
    withHistory ??
    (await prisma.event.findFirst({ orderBy: { createdAt: "asc" } }));

  if (chosen) {
    await setPublicActiveEvent(chosen.id);
    return (await getAdminEventById(chosen.id)) ?? chosen;
  }

  return createEvent({
    title: DEFAULT_EVENT_TITLE,
    votePrice: 100,
    makeActive: true,
  });
}

/**
 * The event the admin edit screens operate on. For PASS 1 the admin edits the
 * public-active event by default; if none is active it falls back to the newest
 * event, and if the database has no events at all it creates a seeded draft and
 * marks it public-active so the admin always has something to configure.
 *
 * (Per-event editing of a specific non-active event is a PASS 2 concern.)
 */
export async function getCurrentEditableEvent(): Promise<Event> {
  const active = await getActivePublicEvent();
  if (active) return active;

  const newest = await prisma.event.findFirst({ orderBy: { createdAt: "desc" } });
  if (newest) return newest;

  return createEvent({ title: DEFAULT_EVENT_TITLE, votePrice: 100, makeActive: true });
}

/* -------------------------------------------------------------------------- */
/* Mutations                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * Creates an event (with its default voter-field config). When `makeActive` is
 * true it becomes the public event, deactivating any previously active one in
 * the same transaction so the single-active invariant always holds.
 */
export async function createEvent(input: {
  title: string;
  votePrice: number;
  subtitle?: string | null;
  makeActive?: boolean;
}): Promise<Event> {
  return prisma.$transaction(async (tx) => {
    if (input.makeActive) {
      await tx.event.updateMany({
        where: { isPublicActive: true },
        data: { isPublicActive: false },
      });
    }
    return tx.event.create({
      data: {
        title: input.title,
        subtitle: input.subtitle ?? null,
        votePrice: input.votePrice,
        status: "DRAFT",
        isPublicActive: Boolean(input.makeActive),
        showLeaderboardDuringVoting: false,
        showResultsAfterClose: true,
        formFields: {
          // eventId is filled by the nested create relation.
          create: defaultFieldConfigRows("").map(({ eventId: _eventId, ...row }) => row),
        },
      },
    });
  });
}

/**
 * Makes `eventId` the single public-active event. Deactivates every other event
 * first, in the same transaction, so at most one event is ever active. Returns
 * false if the event does not exist.
 */
export async function setPublicActiveEvent(eventId: string): Promise<boolean> {
  const target = await prisma.event.findUnique({ where: { id: eventId }, select: { id: true } });
  if (!target) return false;

  await prisma.$transaction([
    prisma.event.updateMany({
      where: { isPublicActive: true, id: { not: eventId } },
      data: { isPublicActive: false },
    }),
    prisma.event.update({ where: { id: eventId }, data: { isPublicActive: true } }),
  ]);
  return true;
}
