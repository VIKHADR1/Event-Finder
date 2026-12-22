"use client"
import { ServerLink as Link, ServerContext } from "./server-link"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { useContext, useState } from "react"
import { Bookmark, Clock3, MapPin, Share2, Check, Users, Link2 } from "lucide-react"
import { fmt, hours } from "@/lib/time"
import { loginPath, send, message } from "@/lib/client"
import type { EventRow } from "@/lib/feed"
import { Avatar, Points } from "./ui"

export type CardRow = Omit<EventRow, "event"> & {
  event: Omit<EventRow["event"], "creatorId" | "status">
}
export function Save({ row, loggedIn }: { row: CardRow; loggedIn: boolean }) {
  const router = useRouter()
  const server = useContext(ServerContext)
  const [saved, setSaved] = useState(row.saved)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  async function toggle() {
    if (server) return server.open("/login?next=" + encodeURIComponent("/events/" + row.event.id))
    if (!loggedIn) return router.push(loginPath())
    setBusy(true)
    setError("")
    setSaved(!saved)
    try {
      await send({ action: "save", eventId: row.event.id, save: !saved })
      router.refresh()
    } catch (e) {
      setSaved(saved)
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <button
        className={"save icon-btn " + (saved ? "marked" : "")}
        aria-label={saved ? "Remove bookmark" : "Save event"}
        aria-pressed={saved}
        disabled={busy}
        onClick={toggle}
      >
        <Bookmark size={19} fill={saved ? "currentColor" : "none"} />
      </button>
      {error && (
        <span role="alert" className="save-error">
          {error}
        </span>
      )}
    </>
  )
}
export function Share({ id }: { id: string }) {
  const server = useContext(ServerContext)
  const [state, setState] = useState("")
  async function share() {
    const url = (server?.origin ?? location.origin) + "/events/" + id
    try {
      if (navigator.share) {
        await navigator.share({ url })
        return
      }
      await navigator.clipboard.writeText(url)
      setState("Link copied")
      setTimeout(() => setState(""), 2000)
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError"))
        window.prompt("Copy this event link", url)
    }
  }
  return (
    <button className="icon-btn share" aria-label="Share event" title="Share event" onClick={share}>
      {state ? <Link2 size={18} /> : <Share2 size={18} />}
      {state && <span role="status">{state}</span>}
    </button>
  )
}
export function Admission({
  row,
  loggedIn,
  detail = false,
}: {
  row: CardRow
  loggedIn: boolean
  detail?: boolean
}) {
  const router = useRouter()
  const server = useContext(ServerContext)
  const { event: e, registration, waiting, faces } = row
  const [status, setStatus] = useState(registration?.status || "CANCELLED")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const initial = registration?.status
  const occupied = e.occupied + Number(status === "REGISTERED") - Number(initial === "REGISTERED")
  const seats = e.capacity === null ? null : Math.max(0, e.capacity - occupied)
  const full = seats === 0
  const joined = status !== "CANCELLED"
  const checked = status === "CHECKED_IN"
  const ended = row.ended
  const closed = ended || row.closed
  const label = checked
    ? "Checked in"
    : ended
      ? "Ended"
      : status === "WAITLISTED"
        ? "Waitlisted"
        : joined
          ? e.requiresRegistration
            ? "Registered"
            : "Going"
          : closed
            ? "Closed"
            : full
              ? "Join waitlist"
              : e.requiresRegistration
                ? "Register"
                : "I'm going"
  async function register() {
    if (server) return server.open("/login?next=" + encodeURIComponent("/events/" + row.event.id))
    if (!loggedIn) return router.push(loginPath())
    if (
      joined &&
      !window.confirm(
        status === "WAITLISTED"
          ? "Leave the waitlist?"
          : "Cancel your RSVP? Your seat may go to someone on the waitlist.",
      )
    )
      return
    setError("")
    setBusy(true)
    setStatus(joined ? "CANCELLED" : full ? "WAITLISTED" : "REGISTERED")
    try {
      const result = await send({ action: "rsvp", eventId: e.id, join: !joined })
      if (result.status) setStatus(result.status)
      router.refresh()
    } catch (err) {
      setStatus(status)
      setError(message(err))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className={"admission " + (detail ? "expanded" : "")}>
      {detail && (
        <div className="detail-count">
          <Users size={17} />
          {occupied} attending{e.capacity ? " of " + e.capacity : ""}
          {waiting ? " · " + waiting + " waitlisted" : ""}
        </div>
      )}
      <div className="between gap-2">
        <div className="attendance">
          {!!faces.length && (
            <div className="faces" aria-label="Attending">
              {faces.map((person, i) => (
                <Avatar key={i} person={person} size={27} />
              ))}
            </div>
          )}
          <span className={full ? "full" : ""}>
            {seats === null
              ? e.requiresRegistration
                ? "Unlimited"
                : "Walk-in"
              : full
                ? "Full"
                : seats + " " + (seats === 1 ? "seat" : "seats") + " left"}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Share id={e.id} />
          <button
            className={"btn rsvp " + (joined ? "confirmed" : full ? "outline" : "")}
            disabled={busy || checked || ended || (closed && !joined)}
            title={joined && !checked ? "Click to cancel" : label}
            onClick={register}
          >
            {joined && !ended && <Check size={16} />}
            {label}
          </button>
        </div>
      </div>
      {detail && joined && !checked && !ended && (
        <button className="subtle mt-3" onClick={register} disabled={busy}>
          {status === "WAITLISTED" ? "Leave waitlist" : "Cancel RSVP"}
        </button>
      )}
      {detail && status === "REGISTERED" && registration?.code && initial === "REGISTERED" && (
        <div className="check-code">
          Your check-in code <strong>{registration.code}</strong>
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
export function EventCard({
  row,
  loggedIn,
  priority,
}: {
  row: CardRow
  loggedIn: boolean
  priority: boolean
}) {
  const e = row.event
  const href = "/events/" + e.id
  return (
    <article className="event-card panel">
      <div className="cover">
        <Link href={href} aria-label={e.title} tabIndex={-1}>
          <Image src={e.coverImageUrl} alt="" fill unoptimized priority={priority} />
        </Link>
        <time className="calendar-tile" dateTime={e.startsAt.toISOString()}>
          {fmt(e.startsAt, "MMM")}
          <b>{fmt(e.startsAt, "dd")}</b>
        </time>
        <Save key={String(row.saved)} row={row} loggedIn={loggedIn} />
      </div>
      <div className="card-body">
        <div className="meta">
          <Points event={e} />
          <span className="faculty">{e.faculty}</span>
        </div>
        <h2>
          <Link href={href}>{e.title}</Link>
        </h2>
        <div className="facts">
          <span>
            <Clock3 />
            {fmt(e.startsAt, "EEE, MMM d")} <b>·</b> {hours(e.startsAt, e.endsAt)}
          </span>
          <span>
            <MapPin />
            <span className="truncate">{e.location}</span>
          </span>
        </div>
        <Admission key={row.registration?.status} row={row} loggedIn={loggedIn} />
      </div>
    </article>
  )
}
