import { and, asc, eq, gt, sql } from "drizzle-orm"
import { z } from "zod"
import { db } from "@/db"
import { events, eventTags, tags } from "@/db/schema"

// Anonymous data only. Never include account, attendee or moderation records in the CDN snapshot.
export async function GET(request: Request) {
  const after = new URL(request.url).searchParams.get("after")
  if (after && !z.uuid().safeParse(after).success) return new Response(null, { status: 400 })
  const rows = await db
    .select({
      id: events.id,
      title: events.title,
      summary: events.summary,
      description: events.description,
      club: events.club,
      faculty: events.faculty,
      location: events.location,
      startsAt: events.startsAt,
      endsAt: events.endsAt,
      coverImageUrl: events.coverImageUrl,
      pointCategory: events.pointCategory,
      pointsAwarded: events.pointsAwarded,
      requiresRegistration: events.requiresRegistration,
      capacity: events.capacity,
      occupied: events.occupied,
      registrationDeadline: events.registrationDeadline,
      createdAt: events.createdAt,
      tags: sql<
        string[]
      >`array(select ${tags.name} from ${tags} join ${eventTags} on ${eventTags.tagId} = ${tags.id} where ${eventTags.eventId} = events.id)`,
    })
    .from(events)
    .where(
      and(
        eq(events.status, "APPROVED"),
        gt(events.endsAt, new Date()),
        after ? gt(events.id, after) : undefined,
      ),
    )
    .orderBy(asc(events.id))
    .limit(101)
  return Response.json(
    { events: rows.slice(0, 100), next: rows.length > 100 ? rows[99].id : null },
    {
      headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" },
    },
  )
}
