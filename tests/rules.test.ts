import test from "node:test"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { actionSchema, eventSchema, feedSchema, studentDomain, mediaSchema } from "@/lib/validation"
import { checkOrigin } from "@/lib/http"
import { csvCell } from "@/lib/roster"
import { fmt, localTime } from "@/lib/time"
import { canManage } from "@/lib/domain"
import type { Member } from "@/db/schema"

test("school domains match only at the email boundary", () => {
  assert(studentDomain("Jane@CAMPUS.EDU", "campus.edu"))
  assert(!studentDomain("x@badcampus.edu", "campus.edu"))
  assert(!studentDomain("x@campus.edu.example.com", "campus.edu"))
})
test("reject cross-origin writes", () => {
  const url = process.env.AUTH_URL || "http://localhost:3000"
  checkOrigin(new Request(url, { headers: { origin: new URL(url).origin } }))
  assert.throws(() =>
    checkOrigin(new Request(url, { headers: { origin: "https://elsewhere.example" } })),
  )
})
test("roster scope", () => {
  const user: Member = {
    id: "a",
    name: "Jane",
    email: "j@campus.edu",
    role: "STUDENT",
    year: 3,
    faculty: "Engineering",
    studentId: null,
    avatar: null,
  }
  assert.equal(canManage(user, { creatorId: "a" }), false)
  assert(canManage({ ...user, role: "ORGANIZER" }, { creatorId: "a" }))
  assert.equal(canManage({ ...user, role: "ORGANIZER" }, { creatorId: "b" }), false)
  assert(canManage({ ...user, role: "FACULTY_ADMIN" }, { creatorId: "b" }))
})
test("idempotency key and exactly one check-in selector required", () => {
  const request = { action: "attend", key: randomUUID(), eventId: randomUUID(), present: true }
  assert(!actionSchema.safeParse(request).success)
  assert(actionSchema.safeParse({ ...request, code: "123456abcdef" }).success)
  assert(
    !actionSchema.safeParse({ ...request, code: "123456abcdef", registrationId: randomUUID() }).success,
  )
  assert(!actionSchema.safeParse({ ...request, key: "", registrationId: randomUUID() }).success)
})
test("schedule, campus time, capacity, uploads and feed defaults", () => {
  const time = "2030-03-15T13:15"
  assert.equal(fmt(localTime(time), "yyyy-MM-dd'T'HH:mm"), time)
  const event = {
    title: "Campus concert",
    summary: "A student concert",
    description: "Join us for the first recital of the year.",
    club: "Viola Club",
    faculty: "Science",
    startsAt: new Date(Date.now() + 86400000).toISOString(),
    endsAt: new Date(Date.now() + 90000000).toISOString(),
    location: "Room 101",
    pointCategory: "PARTICIPATION",
    pointsAwarded: 10,
    requiresRegistration: true,
    registrationDeadline: null,
    capacity: 2,
    tags: ["recital"],
  }
  assert(eventSchema.safeParse(event).success)
  for (const invalid of [
    { endsAt: event.startsAt },
    { registrationDeadline: event.endsAt },
    { capacity: 0 },
    { pointsAwarded: 0 },
    { requiresRegistration: false },
    { coverId: "../../x" },
  ])
    assert(!eventSchema.safeParse({ ...event, ...invalid }).success)
  assert(!mediaSchema.safeParse({ type: "image/svg+xml", size: 9 }).success)
  assert(!mediaSchema.safeParse({ type: "image/jpeg", size: 6 * 1024 * 1024 }).success)
  assert.equal(feedSchema.parse({ sort: "invalid" }).sort, "soonest")
})
test("CSV quotes and spreadsheet formula prefixes", () => {
  assert.equal(csvCell('A"B'), '"A""B"')
  assert.equal(csvCell(" =1+2"), '"\' =1+2"')
})
