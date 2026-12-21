import { and, asc, desc, eq, gt, gte, lt, sql, type SQL } from "drizzle-orm"
import { z } from "zod"
import { db } from "@/db"
import { events, registrations, saved } from "@/db/schema"
import { dayOffset, fmt, localTime } from "./time"
import type { FeedFilters } from "./validation"

export function eventRows(userId?: string) {
  return db
    .select({
      event: events,
      registration: registrations,
      saved: sql<boolean>`${saved.userId} is not null`,
      ended: sql<boolean>`${events.endsAt} <= now()`,
      closed: sql<boolean>`${events.requiresRegistration} and coalesce(${events.registrationDeadline},${events.startsAt}) <= now()`,
      waiting: sql<number>`(select count(*)::int from registrations w where w.event_id=${events.id} and w.status='WAITLISTED')`,
      faces: sql<{ avatar: string | null; name: string }[]>`(select coalesce(json_agg(a),'[]'::json) from
    (select u.avatar,u.name from registrations r join users u on u.id=r.user_id
      where r.event_id=${events.id} and r.status in ('REGISTERED','CHECKED_IN')
      order by r.queued_at,r.id limit 3) a)`,
    })
    .from(events)
    .leftJoin(
      registrations,
      and(eq(registrations.eventId, events.id), userId ? eq(registrations.userId, userId) : sql`false`),
    )
    .leftJoin(saved, and(eq(saved.eventId, events.id), userId ? eq(saved.userId, userId) : sql`false`))
}
export type EventRow = Awaited<ReturnType<typeof eventRows>>[number]
const cursorSchema = z.object({
  value: z.union([z.iso.datetime(), z.number().int().nonnegative().max(2147483647)]),
  id: z.uuid(),
})
function decodeCursor(cursor: string) {
  try {
    return cursorSchema.parse(JSON.parse(Buffer.from(cursor, "base64url").toString()))
  } catch {
    return null
  }
}
export async function feed(f: FeedFilters, userId?: string, limit = 8) {
  const now = new Date()
  const filters: SQL[] = [eq(events.status, "APPROVED"), gt(events.endsAt, now)]
  if (f.saved) filters.push(sql`${saved.userId} is not null`)
  if (f.category) filters.push(eq(events.pointCategory, f.category))
  if (f.faculty) filters.push(eq(events.faculty, f.faculty))
  if (f.access) filters.push(eq(events.requiresRegistration, f.access === "required"))
  if (f.date === "today" || f.date === "week") {
    const days = f.date === "today" ? 1 : 8 - Number(fmt(now, "i"))
    filters.push(lt(events.startsAt, localTime(dayOffset(days, now))))
  }
  if (f.date === "range") {
    if (f.from) filters.push(gte(events.startsAt, localTime(f.from)))
    if (f.to) filters.push(lt(events.startsAt, localTime(dayOffset(1, localTime(f.to)))))
  }
  if (f.availability) {
    filters.push(
      sql`(not ${events.requiresRegistration} or coalesce(${events.registrationDeadline},${events.startsAt}) > ${now.toISOString()}::timestamptz)`,
    )
    filters.push(
      f.availability === "seats"
        ? sql`(${events.capacity} is null or ${events.occupied} < ${events.capacity})`
        : sql`${events.occupied} >= ${events.capacity}`,
    )
  }
  if (f.q) {
    const pattern = "%" + f.q.replace(/[\\%_]/g, "\\$&") + "%"
    filters.push(sql`((${events.title} || ' ' || ${events.summary} || ' ' || ${events.description} || ' ' || ${events.club} || ' ' || ${events.location}) ilike ${pattern}
   or ${events.id} in (select et.event_id from event_tags et join tags t on et.tag_id=t.id where t.name ilike ${pattern}))`)
  }
  const field = (
    { soonest: "startsAt", popular: "occupied", points: "pointsAwarded", newest: "createdAt" } as const
  )[f.sort]
  const col = events[field]
  const order = f.sort === "soonest" ? asc : desc
  const cursor = f.cursor ? decodeCursor(f.cursor) : null
  if (
    cursor &&
    (typeof cursor.value === "number") === (field === "occupied" || field === "pointsAwarded")
  ) {
    filters.push(
      sql`(${col},${events.id}) ${order === asc ? sql`>` : sql`<`} (${cursor.value},${cursor.id})`,
    )
  }
  const rows = await eventRows(userId)
    .where(and(...filters))
    .orderBy(order(col), order(events.id))
    .limit(limit + 1)
  const last = rows[limit - 1]?.event
  return {
    rows: rows.slice(0, limit),
    next:
      rows.length > limit
        ? Buffer.from(JSON.stringify({ value: last[field], id: last.id })).toString("base64url")
        : null,
  }
}
