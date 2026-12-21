import { eq, and, desc, gt, inArray } from "drizzle-orm"
import Link from "next/link"
import { Bookmark, CalendarDays, CheckCheck, Send, Plus, Settings2 } from "lucide-react"
import { signedIn } from "@/auth"
import { db } from "@/db"
import { events, registrations } from "@/db/schema"
import { progress } from "@/lib/domain"
import { Progress, Avatar, Points, Rays } from "@/components/ui"
import { EventItem } from "@/components/event-list"
export const metadata = { title: "Dashboard" }
export default async function Dashboard() {
  const user = await signedIn("/dashboard")
  const mine = eq(registrations.userId, user.id)
  const [stats, upcoming, history, submitted] = await Promise.all([
    progress(user.id),
    db
      .select({ event: events, registration: registrations })
      .from(registrations)
      .innerJoin(events, eq(registrations.eventId, events.id))
      .where(
        and(
          mine,
          inArray(registrations.status, ["WAITLISTED", "REGISTERED"]),
          gt(events.endsAt, new Date()),
        ),
      )
      .orderBy(events.startsAt),
    db
      .select({ event: events })
      .from(registrations)
      .innerJoin(events, eq(registrations.eventId, events.id))
      .where(and(mine, eq(registrations.status, "CHECKED_IN")))
      .orderBy(desc(registrations.checkedInAt)),
    db.select().from(events).where(eq(events.creatorId, user.id)).orderBy(desc(events.createdAt)),
  ])
  return (
    <div className="page">
      <h1>
        My dashboard
        <Rays />
      </h1>
      <div className="dash-header">
        <section className="panel block-panel profile">
          <div className="person">
            <Avatar person={user} size={64} />
            <div>
              <h2>{user.name}</h2>
              <small>
                {user.role === "STUDENT"
                  ? user.faculty + (user.year ? " · Year " + user.year : "")
                  : user.role === "ORGANIZER"
                    ? "Organizer · " + user.faculty
                    : "Faculty admin · " + user.faculty}
              </small>
            </div>
          </div>
          <p>
            {user.email}
            {user.studentId && " · " + user.studentId}
          </p>
          <div className="row-actions">
            <Link className="btn outline" href="/?saved=1">
              <Bookmark size={16} />
              Saved events
            </Link>
            {user.role !== "STUDENT" && (
              <Link className="btn outline" href="/admin">
                <Settings2 size={16} />
                Console
              </Link>
            )}
          </div>
        </section>
        <Progress stats={stats} />
      </div>
      <div className="stack">
        <section className="panel block-panel">
          <div className="section-heading">
            <h2>
              <CalendarDays />
              Upcoming RSVPs
            </h2>
            <Link href="/" className="accent-text">
              Find events
            </Link>
          </div>
          {upcoming.length ? (
            upcoming.map(({ event, registration: r }) => (
              <EventItem key={event.id} event={event} note={event.location}>
                {r.status === "WAITLISTED" ? (
                  <span className="badge amber">Waitlisted</span>
                ) : (
                  <Link href={"/events/" + event.id} className="badge green">
                    Registered · View code
                  </Link>
                )}
              </EventItem>
            ))
          ) : (
            <p className="muted">No upcoming RSVPs. Find your next campus event.</p>
          )}
        </section>
        <section className="panel block-panel">
          <h2>
            <CheckCheck />
            Verified attendance
          </h2>
          {history.length ? (
            history.map(({ event }) => (
              <EventItem key={event.id} event={event}>
                <Points event={event} />
              </EventItem>
            ))
          ) : (
            <p className="muted">Verified events and earned points will appear here.</p>
          )}
        </section>
        <section className="panel block-panel">
          <div className="section-heading">
            <h2>
              <Send />
              My submissions
            </h2>
            <Link href="/events/new" className="accent-text flex items-center gap-1">
              <Plus size={14} />
              Post event
            </Link>
          </div>
          {submitted.length ? (
            submitted.map((e) => (
              <EventItem key={e.id} event={e}>
                <span
                  className={
                    "badge " +
                    (e.status === "APPROVED" ? "green" : e.status === "REJECTED" ? "error" : "amber")
                  }
                >
                  {e.status === "PENDING_REVIEW"
                    ? "Pending review"
                    : e.status === "APPROVED"
                      ? "Approved"
                      : "Rejected"}
                </span>
              </EventItem>
            ))
          ) : (
            <p className="muted">You haven’t submitted an event yet.</p>
          )}
        </section>
      </div>
    </div>
  )
}
