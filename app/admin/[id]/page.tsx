import { notFound } from "next/navigation"
import { and, ilike, or, gt } from "drizzle-orm"
import { z } from "zod"
import Link from "next/link"
import { Download, ArrowLeft, Search } from "lucide-react"
import { signedIn } from "@/auth"
import { managedEvent, activeRoster, rosterRows } from "@/lib/roster"
import { users, registrations } from "@/db/schema"
import { fmt } from "@/lib/time"
import { Avatar } from "@/components/ui"
import { CheckIn } from "@/components/mutations"
export const metadata = { title: "Check-in roster" }

export default async function Roster({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ q?: string; after?: string }>
}) {
  const { id } = await params
  const user = await signedIn("/admin/" + id)
  const event = await managedEvent(id, user)
  if (!event) notFound()
  const query = await searchParams
  const q = typeof query.q === "string" ? query.q.trim().slice(0, 100) : ""
  const after = z.uuid().safeParse(query.after)
  const pattern = "%" + q + "%"
  const rows = await rosterRows()
    .where(
      and(
        activeRoster(id),
        after.success ? gt(registrations.id, after.data) : undefined,
        q
          ? or(ilike(users.name, pattern), ilike(users.email, pattern), ilike(users.studentId, pattern))
          : undefined,
      ),
    )
    .orderBy(registrations.id)
    .limit(51)
  return (
    <div className="page">
      <Link className="crumb" href="/admin">
        <ArrowLeft size={16} />
        Console
      </Link>
      <h1>{event.title}</h1>
      <p className="muted mt-2 mb-6">
        {fmt(event.startsAt, "MMM d, yyyy · h:mm a")} · {event.occupied} attending ·{" "}
        {event.pointsAwarded} {event.pointCategory.toLowerCase()} points
      </p>
      <section className="panel block-panel">
        <div className="section-heading">
          <h2>Check-in roster</h2>
          <a className="btn outline" href={"/api/report/" + id}>
            <Download size={16} />
            Export CSV
          </a>
        </div>
        <div className="between flex-wrap gap-4 my-5">
          <CheckIn eventId={id} />
          <form className="row-actions">
            <label className="field">
              <input
                aria-label="Search roster"
                placeholder="Name, ID or email"
                defaultValue={q}
                name="q"
              />
            </label>
            <button className="btn outline" aria-label="Search roster">
              <Search size={16} />
            </button>
          </form>
        </div>
        {q && (
          <Link className="accent-text" href={"/admin/" + id}>
            Clear search
          </Link>
        )}
        {rows.slice(0, 50).map((row) => (
          <div key={row.id} className="event-item">
            <div className="person">
              <Avatar person={row} />
              <div>
                {row.name}
                <small>
                  {row.email} · {row.studentId || "No ID"}
                </small>
              </div>
            </div>
            <div className="row-actions">
              {row.status === "WAITLISTED" ? (
                <span className="badge amber">Waitlisted</span>
              ) : (
                <>
                  {row.status === "CHECKED_IN" && (
                    <span className="badge green">Verified · {row.points} pts</span>
                  )}
                  <CheckIn eventId={id} id={row.id} present={row.status === "CHECKED_IN"} />
                </>
              )}
            </div>
          </div>
        ))}
        {!rows.length && <p className="muted">No matching students.</p>}
        <div className="row-actions mt-4">
          {after.success && (
            <Link href={"?q=" + encodeURIComponent(q)} className="btn outline">
              First page
            </Link>
          )}
          {rows.length > 50 && (
            <Link className="btn" href={"?q=" + encodeURIComponent(q) + "&after=" + rows[49].id}>
              Next page
            </Link>
          )}
        </div>
      </section>
    </div>
  )
}
