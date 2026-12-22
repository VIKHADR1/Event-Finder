import type { CardRow } from "@/components/event-card"
import { dayOffset, fmt, localTime } from "@/lib/time"
import type { FeedFilters } from "@/lib/validation"

export const origin =
  process.env.NEXT_PUBLIC_EVENT_ORIGIN || "https://campuspulse-events-h85s.onrender.com"
type Dates = "startsAt" | "endsAt" | "createdAt" | "registrationDeadline"
export type Listing = Omit<CardRow["event"], Dates> & {
  startsAt: string
  endsAt: string
  createdAt: string
  registrationDeadline: string | null
  tags: string[]
}

export async function catalog(signal: AbortSignal): Promise<Listing[]> {
  const all: Listing[] = []
  let after: string | null = null
  do {
    const url = new URL("/api/discover", origin)
    if (after) url.searchParams.set("after", after)
    const response = await fetch(url, { credentials: "omit", signal })
    if (!response.ok) throw Error("Events unavailable")
    const page: { events: Listing[]; next: string | null } = await response.json()
    all.push(...page.events)
    after = page.next
  } while (after)
  return all
}

export function browse(all: Listing[], f: FeedFilters, now: Date) {
  const from = f.date === "range" && f.from ? localTime(f.from) : null
  const until =
    f.date === "today"
      ? localTime(dayOffset(1, now))
      : f.date === "week"
        ? localTime(dayOffset(8 - Number(fmt(now, "i")), now))
        : f.date === "range" && f.to
          ? localTime(dayOffset(1, localTime(f.to)))
          : null
  const rows: CardRow[] = []
  for (const item of all) {
    const endsAt = new Date(item.endsAt)
    const startsAt = new Date(item.startsAt)
    const registrationDeadline = item.registrationDeadline ? new Date(item.registrationDeadline) : null
    const closed = item.requiresRegistration && (registrationDeadline ?? startsAt) <= now
    const full = item.capacity !== null && item.occupied >= item.capacity
    if (endsAt <= now || (from && startsAt < from) || (until && startsAt >= until)) continue
    if (f.faculty && item.faculty !== f.faculty) continue
    if (f.category && item.pointCategory !== f.category) continue
    if (f.access && item.requiresRegistration !== (f.access === "required")) continue
    if (f.availability && (closed || full !== (f.availability === "waitlist"))) continue
    if (
      f.q &&
      ![item.title, item.summary, item.description, item.club, item.location, ...item.tags]
        .join(" ")
        .toLowerCase()
        .includes(f.q.toLowerCase())
    )
      continue
    rows.push({
      event: {
        ...item,
        startsAt,
        endsAt,
        registrationDeadline,
        createdAt: new Date(item.createdAt),
        coverImageUrl: item.coverImageUrl.startsWith("/api/")
          ? origin + item.coverImageUrl
          : item.coverImageUrl,
      },
      ended: false,
      closed,
      registration: null,
      saved: false,
      faces: [],
      waiting: 0,
    })
  }
  const field = (
    { soonest: "startsAt", popular: "occupied", points: "pointsAwarded", newest: "createdAt" } as const
  )[f.sort]
  const direction = f.sort === "soonest" ? 1 : -1
  rows.sort(
    (a, b) =>
      direction *
      (Number(a.event[field]) - Number(b.event[field]) || a.event.id.localeCompare(b.event.id)),
  )
  const offset = Number(f.cursor)
  const start = Number.isSafeInteger(offset) && offset >= 0 && offset < rows.length ? offset : 0
  return { rows: rows.slice(start, start + 8), next: rows.length > start + 8 ? String(start + 8) : null }
}
