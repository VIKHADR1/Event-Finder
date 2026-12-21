import { eq, and, desc, sql } from "drizzle-orm"
import Link from "next/link"
import { redirect } from "next/navigation"
import { UsersRound, ClipboardList, Flag, ChevronRight } from "lucide-react"
import { signedIn } from "@/auth"
import { db } from "@/db"
import { events, comments, users } from "@/db/schema"
import { config } from "@/lib/domain"
import { EventItem } from "@/components/event-list"
import { Rays } from "@/components/ui"
import { Settings, Review, ManageComment } from "@/components/mutations"

export const metadata = { title: "Console" }
export default async function Admin() {
  const user = await signedIn("/admin")
  if (user.role === "STUDENT") redirect("/dashboard")
  const admin = user.role === "FACULTY_ADMIN"
  const [rules, queue, reports, rosters] = await Promise.all([
    config(),
    admin
      ? db
          .select({ event: events, name: users.name })
          .from(events)
          .innerJoin(users, eq(users.id, events.creatorId))
          .where(eq(events.status, "PENDING_REVIEW"))
          .orderBy(events.createdAt)
      : [],
    admin
      ? db
          .select({ comment: comments, title: events.title })
          .from(comments)
          .innerJoin(events, eq(events.id, comments.eventId))
          .where(and(eq(comments.isHidden, false), eq(comments.reported, true)))
          .orderBy(desc(comments.createdAt))
      : [],
    db
      .select()
      .from(events)
      .where(and(eq(events.status, "APPROVED"), admin ? undefined : eq(events.creatorId, user.id)))
      .orderBy(sql`${events.endsAt} < now()`, events.startsAt),
  ])
  return (
    <div className="page">
      <h1>
        {admin ? "Faculty" : "Organizer"} console
        <Rays />
      </h1>
      <div className={admin ? "split mt-7" : "mt-7"}>
        <div className="stack">
          {admin && (
            <section className="panel block-panel">
              <h2>
                <ClipboardList />
                Pending review ({queue.length})
              </h2>
              {queue.length ? (
                queue.map(({ event, name }) => (
                  <EventItem event={event} key={event.id} note={name}>
                    <Review id={event.id} />
                  </EventItem>
                ))
              ) : (
                <p className="muted">All caught up. No events awaiting review.</p>
              )}
            </section>
          )}
          {admin && (
            <section className="panel block-panel">
              <h2>
                <Flag />
                Reported comments ({reports.length})
              </h2>
              {reports.length ? (
                reports.map(({ comment: c, title }) => (
                  <div className="comment" key={c.id}>
                    <div className="grow">
                      <Link className="accent-text" href={"/events/" + c.eventId}>
                        {title}
                      </Link>
                      <p>{c.body}</p>
                      <ManageComment id={c.id} admin reported />
                    </div>
                  </div>
                ))
              ) : (
                <p className="muted">No open reports.</p>
              )}
            </section>
          )}
          <section className="panel block-panel">
            <h2>
              <UsersRound />
              Event rosters
            </h2>
            <p className="muted">
              Select a roster to check in students or download attendance and points.
            </p>
            {rosters.map((e) => (
              <EventItem key={e.id} event={e} note={e.occupied + " attending"}>
                <Link className="btn outline" href={"/admin/" + e.id}>
                  Roster
                  <ChevronRight size={15} />
                </Link>
              </EventItem>
            ))}
          </section>
        </div>
        {admin && <Settings minimum={rules.minimum} autoApprove={rules.autoApprove} />}
      </div>
    </div>
  )
}
