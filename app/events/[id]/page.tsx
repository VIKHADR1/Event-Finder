import { and, desc, eq } from "drizzle-orm"
import { z } from "zod"
import Image from "next/image"
import Link from "next/link"
import { notFound } from "next/navigation"
import { ArrowLeft, CalendarDays, Clock3, MapPin, Landmark, Ticket, UsersRound } from "lucide-react"
import { current } from "@/auth"
import { db } from "@/db"
import { events, eventTags, tags, comments, users } from "@/db/schema"
import { eventRows } from "@/lib/feed"
import { canManage } from "@/lib/domain"
import { fmt, hours, zone } from "@/lib/time"
import { Points, Avatar } from "@/components/ui"
import { Admission, Save } from "@/components/event-card"
import { Review, CommentForm, ManageComment } from "@/components/mutations"

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const user = await current()
  const [row] = await eventRows(user?.id).where(eq(events.id, id))
  if (!row) notFound()
  const e = row.event
  const approved = e.status === "APPROVED"
  const admin = user?.role === "FACULTY_ADMIN"
  if (!approved && !admin && user?.id !== e.creatorId) notFound()
  const [labels, thread] = await Promise.all([
    db
      .select({ name: tags.name })
      .from(eventTags)
      .innerJoin(tags, eq(tags.id, eventTags.tagId))
      .where(eq(eventTags.eventId, id)),
    db
      .select({ comment: comments, name: users.name, avatar: users.avatar })
      .from(comments)
      .innerJoin(users, eq(users.id, comments.userId))
      .where(and(eq(comments.eventId, id), eq(comments.isHidden, false)))
      .orderBy(desc(comments.createdAt)),
  ])
  return (
    <div className="page">
      <Link href={approved ? "/" : admin ? "/admin" : "/dashboard"} className="crumb">
        <ArrowLeft size={16} />
        {approved ? "Discover events" : admin ? "Console" : "Dashboard"}
      </Link>
      <div className="split">
        <div className="stack">
          <article className="panel overflow-hidden">
            <div className="hero">
              <Image unoptimized fill priority src={e.coverImageUrl} alt="" />
              {approved && <Save key={String(row.saved)} row={row} loggedIn={!!user} />}
            </div>
            <div className="block-panel prose-block">
              <div className="meta">
                <Points event={e} />
                <span className="faculty">{e.faculty}</span>
              </div>
              <h1>{e.title}</h1>
              <p className="muted">{e.summary}</p>
              <h2>About this event</h2>
              <p className="whitespace-pre-wrap">{e.description}</p>
              <div className="row-actions mt-5">
                {labels.map((l) => (
                  <Link
                    className="badge bg-slate-100 text-slate-600"
                    href={"/?q=" + encodeURIComponent(l.name)}
                    key={l.name}
                  >
                    #{l.name}
                  </Link>
                ))}
              </div>
            </div>
          </article>
        </div>
        <aside className="panel block-panel event-info">
          <h2>
            {approved
              ? "Event information"
              : e.status === "REJECTED"
                ? "Submission rejected"
                : "Pending review"}
          </h2>
          <div className="facts">
            <span>
              <CalendarDays />
              {fmt(e.startsAt, "EEEE, MMMM d, yyyy")}
            </span>
            <span>
              <Clock3 />
              {hours(e.startsAt, e.endsAt)} · {zone}
            </span>
            <span>
              <MapPin />
              {/^https?:\/\//i.test(e.location) ? (
                <a href={e.location} className="accent-text" target="_blank" rel="noopener noreferrer">
                  Open meeting link
                </a>
              ) : (
                e.location
              )}
            </span>
            <span>
              <Landmark />
              {e.club}
            </span>
            <span>
              <Ticket />
              {e.requiresRegistration ? "Registration required" : "Open walk-in"}
            </span>
            {e.registrationDeadline && (
              <span>Register by {fmt(e.registrationDeadline, "MMM d, h:mm a")}</span>
            )}
          </div>
          {approved ? (
            <Admission key={row.registration?.status} row={row} loggedIn={!!user} detail />
          ) : admin && e.status === "PENDING_REVIEW" ? (
            <Review id={id} />
          ) : null}
          {approved && canManage(user, e) && (
            <Link className="btn outline mt-4" href={"/admin/" + id}>
              <UsersRound size={17} />
              Manage roster
            </Link>
          )}
        </aside>
        {approved && (
          <section className="panel block-panel thread">
            <h2>Questions & comments ({thread.length})</h2>
            {user ? (
              <CommentForm eventId={id} />
            ) : (
              <Link href={"/login?next=/events/" + id} className="accent-text block mt-4">
                Sign in to join the conversation
              </Link>
            )}
            {thread.map(({ comment: c, name, avatar }) => (
              <div key={c.id} className="comment">
                <Avatar person={{ name, avatar }} />
                <div className="min-w-0 grow">
                  <div className="between flex-wrap gap-2">
                    <strong>{name}</strong>
                    <small>{fmt(c.createdAt, "MMM d, h:mm a")}</small>
                  </div>
                  <p className="whitespace-pre-wrap my-2">{c.body}</p>
                  {user && (admin || c.userId !== user.id) && (
                    <ManageComment id={c.id} admin={admin} reported={c.reported} />
                  )}
                </div>
              </div>
            ))}
          </section>
        )}
      </div>
    </div>
  )
}
