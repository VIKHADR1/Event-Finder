import { and, eq, sql, inArray } from "drizzle-orm"
import { db, type Tx } from "@/db"
import {
  events,
  registrations,
  ledger,
  settings,
  checkinRequests,
  eventTags,
  tags,
  type Member,
  type CampusEvent,
} from "@/db/schema"
import type { Action } from "./validation"

export class Problem extends Error {
  constructor(
    message: string,
    public status = 400,
    public code = "INVALID_REQUEST",
  ) {
    super(message)
  }
}
export function canManage(user: Member | null, e: Pick<CampusEvent, "creatorId">) {
  return user?.role === "FACULTY_ADMIN" || (user?.role === "ORGANIZER" && user.id === e.creatorId)
}
export function requireAdmin(user: Member) {
  if (user.role !== "FACULTY_ADMIN")
    throw new Problem("Faculty admin access required.", 403, "FORBIDDEN")
}
export async function config() {
  const [row] = await db.select().from(settings).where(eq(settings.id, 1))
  return row
}
export async function attachTags(tx: Tx, eventId: string, names: string[]) {
  const ordered = [...new Set(names)].sort()
  if (!ordered.length) return
  await tx
    .insert(tags)
    .values(ordered.map((name) => ({ name })))
    .onConflictDoNothing()
  const rows = await tx.select({ tagId: tags.id }).from(tags).where(inArray(tags.name, ordered))
  await tx
    .insert(eventTags)
    .values(rows.map((row) => ({ ...row, eventId })))
    .onConflictDoNothing()
}
async function lockedEvent(tx: Tx, id: string) {
  const [e] = await tx.select().from(events).where(eq(events.id, id)).for("update")
  if (e?.status !== "APPROVED") throw new Problem("Event is unavailable.", 404, "UNAVAILABLE")
  return e
}
export async function rsvp(eventId: string, userId: string, join: boolean) {
  return db.transaction(async (tx) => {
    // All admission, cancellation, promotion and check-in paths lock this row first.
    const e = await lockedEvent(tx, eventId)
    const [r] = await tx
      .select()
      .from(registrations)
      .where(and(eq(registrations.eventId, eventId), eq(registrations.userId, userId)))
    const now = new Date()
    if (e.endsAt <= now || r?.status === "CHECKED_IN")
      throw new Problem("Attendance is already final.", 409, "FINAL")
    if (join) {
      if (r && r.status !== "CANCELLED") return r.status
      if (e.requiresRegistration && (e.registrationDeadline ?? e.startsAt) <= now)
        throw new Problem("Registration has closed.", 409, "CLOSED")
      const status = e.capacity !== null && e.occupied >= e.capacity ? "WAITLISTED" : "REGISTERED"
      await tx
        .insert(registrations)
        .values({ eventId, userId, status })
        .onConflictDoUpdate({
          target: [registrations.eventId, registrations.userId],
          set: { status, queuedAt: sql`clock_timestamp()`, code: sql`default` },
        })
      return status
    }
    if (!r || r.status === "CANCELLED") return "CANCELLED"
    await tx.update(registrations).set({ status: "CANCELLED" }).where(eq(registrations.id, r.id))
    if (r.status === "REGISTERED") {
      const [next] = await tx
        .select({ id: registrations.id })
        .from(registrations)
        .where(and(eq(registrations.eventId, eventId), eq(registrations.status, "WAITLISTED")))
        .orderBy(registrations.queuedAt, registrations.id)
        .limit(1)
        .for("update")
      if (next)
        await tx.update(registrations).set({ status: "REGISTERED" }).where(eq(registrations.id, next.id))
    }
    return "CANCELLED"
  })
}
export async function attendance(user: Member, input: Extract<Action, { action: "attend" }>) {
  const { eventId, code, registrationId, present, key } = input
  return db.transaction(async (tx) => {
    const e = await lockedEvent(tx, eventId)
    if (!canManage(user, e)) throw new Problem("You cannot manage this roster.", 403, "FORBIDDEN")
    const [r] = await tx
      .select()
      .from(registrations)
      .where(
        and(
          eq(registrations.eventId, eventId),
          registrationId ? eq(registrations.id, registrationId) : eq(registrations.code, code ?? ""),
        ),
      )
      .for("update")
    if (!r || !["REGISTERED", "CHECKED_IN"].includes(r.status))
      throw new Problem("No active registration matches.", 404, "NO_REGISTRATION")
    // Record even no-op requests so a late retry cannot undo a subsequent correction.
    const [created] = await tx
      .insert(checkinRequests)
      .values({ key, registrationId: r.id, staffId: user.id, present })
      .onConflictDoNothing()
      .returning({ key: checkinRequests.key })
    if (!created) {
      const [previous] = await tx.select().from(checkinRequests).where(eq(checkinRequests.key, key))
      if (
        previous.registrationId !== r.id ||
        previous.staffId !== user.id ||
        previous.present !== present
      )
        throw new Problem("Check-in key already used.", 409, "KEY_USED")
      return
    }
    if ((r.status === "CHECKED_IN") === present) return
    await tx
      .update(registrations)
      .set({ status: present ? "CHECKED_IN" : "REGISTERED", checkedInAt: present ? new Date() : null })
      .where(eq(registrations.id, r.id))
    await tx
      .insert(ledger)
      .values({
        eventId,
        userId: r.userId,
        category: e.pointCategory,
        points: e.pointsAwarded * (present ? 1 : -1),
        reason: present ? "Attendance verified" : "Check-in reversed",
        awardedById: user.id,
        key,
      })
  })
}
export async function progress(userId: string) {
  const [stats] = await db
    .select({
      participation: sql<number>`coalesce(sum(points) filter(where category='PARTICIPATION'),0)::int`,
      organizer: sql<number>`coalesce(sum(points) filter(where category='ORGANIZER'),0)::int`,
      count: sql<number>`(select count(*)::int from registrations where user_id=${userId} and status='CHECKED_IN')`,
      minimum: sql<number>`(select minimum from settings where id=1)`,
    })
    .from(ledger)
    .where(eq(ledger.userId, userId))
  return stats
}
