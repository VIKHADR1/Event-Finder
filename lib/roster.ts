import { and, eq, ne, sql } from "drizzle-orm"
import { db } from "@/db"
import { events, users, registrations, type Member } from "@/db/schema"
import { canManage } from "./domain"
import { z } from "zod"

export async function managedEvent(id: string, user: Member) {
  if (!z.uuid().safeParse(id).success) return null
  const [event] = await db
    .select()
    .from(events)
    .where(and(eq(events.id, id), eq(events.status, "APPROVED")))
  return event && canManage(user, event) ? event : null
}
export function rosterRows() {
  return db
    .select({
      id: registrations.id,
      name: users.name,
      email: users.email,
      studentId: users.studentId,
      avatar: users.avatar,
      status: registrations.status,
      checkedInAt: registrations.checkedInAt,
      joined: registrations.queuedAt,
      points: sql<number>`(select coalesce(sum(l.points),0)::int from point_ledger l where l.event_id=${registrations.eventId} and l.user_id=${registrations.userId})`,
    })
    .from(registrations)
    .innerJoin(users, eq(users.id, registrations.userId))
}
export function activeRoster(id: string) {
  return and(eq(registrations.eventId, id), ne(registrations.status, "CANCELLED"))
}
export function csvCell(raw: unknown) {
  const value = String(raw ?? "")
  return '"' + (/^[\s]*[=+@-]/.test(value) ? "'" : "") + value.replaceAll('"', '""') + '"'
}
