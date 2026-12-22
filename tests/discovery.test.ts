import assert from "node:assert/strict"
import { test } from "node:test"
import { browse, type Listing } from "../frontend/catalog"
import { feedSchema } from "../lib/validation"

const now = new Date("2026-12-22T06:00:00Z")
const event: Listing = {
  id: "a",
  title: "Design night",
  club: "Campus club",
  tags: ["typography"],
  summary: "Type workshop",
  description: "A lettering class",
  location: "Main hall",
  faculty: "Arts & Humanities",
  pointCategory: "PARTICIPATION",
  pointsAwarded: 5,
  capacity: 10,
  occupied: 9,
  requiresRegistration: true,
  registrationDeadline: null,
  coverImageUrl: "/photos/campus.jpg",
  startsAt: "2026-12-22T09:00:00Z",
  endsAt: "2026-12-22T11:00:00Z",
  createdAt: "2026-12-01T01:00:00Z",
}
test("the snapshot hides ended events and filters tags, dates and availability", () => {
  const rows = [
    event,
    { ...event, id: "b", occupied: 10 },
    { ...event, id: "c", endsAt: now.toISOString() },
  ]
  const find = (values: Record<string, string>) =>
    browse(rows, feedSchema.parse(values), now).rows.map((row) => row.event.id)
  assert.deepEqual(find({ q: "TypoGRAPHY", date: "today", availability: "seats" }), ["a"])
  assert.deepEqual(find({ availability: "waitlist" }), ["b"])
  assert.deepEqual(find({ date: "range", from: "2026-12-23" }), [])
  assert.deepEqual(find({ category: "ORGANIZER" }), [])
})
test("local pagination follows sort order without mutating the snapshot", () => {
  const rows = Array.from({ length: 10 }, (_, i) => ({ ...event, id: String(i), pointsAwarded: i + 1 }))
  const first = browse(rows, feedSchema.parse({ sort: "points" }), now)
  assert.equal(first.rows[0].event.pointsAwarded, 10)
  assert.equal(rows[0].pointsAwarded, 1)
  const last = browse(rows, feedSchema.parse({ sort: "points", cursor: first.next }), now)
  assert.deepEqual(
    last.rows.map((row) => row.event.pointsAwarded),
    [2, 1],
  )
  assert.equal(last.next, null)
})
