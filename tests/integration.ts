import "dotenv/config"
import test from "node:test"
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import postgres from "postgres"
import { migrate } from "drizzle-orm/postgres-js/migrator"
import { asc, eq, and } from "drizzle-orm"
import { users, events, registrations, ledger } from "@/db/schema"
import { feedSchema } from "@/lib/validation"

test(
  "admission under contention, FIFO, immutable credits and feed cursors",
  { timeout: 120000 },
  async (t) => {
    const url = new URL(process.env.DATABASE_URL || "")
    assert(
      ["localhost", "127.0.0.1"].includes(url.hostname),
      "Run this test with the local Compose database.",
    )
    const control = postgres(url.href, { max: 1 })
    const name = "campuspulse_test_" + randomUUID().replaceAll("-", "")
    await control`CREATE DATABASE ${control(name)}`
    url.pathname = "/" + name
    process.env.DATABASE_URL = url.href
    const { db, pool } = await import("@/db")
    try {
      await migrate(db, { migrationsFolder: "db/migrations" })
      const { progress, attendance, rsvp, attachTags } = await import("@/lib/domain")
      const { feed } = await import("@/lib/feed")
      const [admin] = await db
        .insert(users)
        .values({ name: "Admin", email: "admin@campus.edu", faculty: "Science", role: "FACULTY_ADMIN" })
        .returning()
      const students = await db
        .insert(users)
        .values(
          Array.from({ length: 1000 }, (_, i) => ({
            name: "Test " + i,
            email: i + "@campus.edu",
            faculty: "Science",
          })),
        )
        .returning()
      const [event] = await db
        .insert(events)
        .values(
          Array.from({ length: 11 }, (_, i) => ({
            status: "APPROVED" as const,
            creatorId: admin.id,
            title: "Workshop " + i,
            summary: "Summary",
            description: "Description",
            club: "Book Society",
            faculty: "Science",
            location: "Hall A",
            coverImageUrl: "/photos/campus.jpg",
            startsAt: new Date(Date.now() + 86400000),
            endsAt: new Date(Date.now() + 90000000),
            pointCategory: "ORGANIZER" as const,
            pointsAwarded: 15,
            capacity: 25,
          })),
        )
        .returning()
      const start = Date.now()
      const results = await Promise.all(students.map((student) => rsvp(event.id, student.id, true)))
      t.diagnostic("1,000 simultaneous RSVP calls completed in " + (Date.now() - start) + " ms")
      assert.equal(results.filter((s) => s === "REGISTERED").length, 25)
      assert.equal(results.filter((s) => s === "WAITLISTED").length, 975)
      const queue = (status: "REGISTERED" | "WAITLISTED") =>
        db
          .select()
          .from(registrations)
          .where(and(eq(registrations.eventId, event.id), eq(registrations.status, status)))
          .orderBy(asc(registrations.queuedAt), asc(registrations.id))
      const [first, second] = await queue("WAITLISTED")
      const [seat] = await queue("REGISTERED")
      await Promise.all(Array.from({ length: 8 }, () => rsvp(event.id, seat.userId, false)))
      assert.equal((await queue("REGISTERED")).length, 25)
      assert((await queue("REGISTERED")).some((r) => r.id === first.id))
      assert.equal((await queue("WAITLISTED"))[0].id, second.id)
      assert.equal(await rsvp(event.id, seat.userId, true), "WAITLISTED")
      const request = {
        action: "attend" as const,
        eventId: event.id,
        code: first.code,
        present: true,
        key: randomUUID(),
      }
      await assert.rejects(attendance(students[0], request))
      await Promise.all(Array.from({ length: 10 }, () => attendance(admin, request)))
      assert.deepEqual(await progress(first.userId), {
        count: 1,
        participation: 0,
        organizer: 15,
        minimum: 3,
      })
      const redundant = { ...request, key: randomUUID() }
      await attendance(admin, redundant)
      await attendance(admin, { ...request, key: randomUUID(), present: false })
      await attendance(admin, redundant)
      await attendance(admin, request)
      assert.deepEqual(await progress(first.userId), {
        count: 0,
        participation: 0,
        organizer: 0,
        minimum: 3,
      })
      assert.equal((await db.select().from(ledger)).length, 2)
      await assert.rejects(db.update(ledger).set({ points: 0 }))
      await assert.rejects(db.delete(ledger))
      await db.transaction((tx) => attachTags(tx, event.id, ["uniquetag"]))
      assert.equal((await feed(feedSchema.parse({ q: "uniquetag" }))).rows.length, 1)
      assert.equal(
        (await feed(feedSchema.parse({ availability: "waitlist" }))).rows[0].event.occupied,
        25,
      )
      for (const sort of ["popular", "soonest", "points", "newest"]) {
        const page = await feed(feedSchema.parse({ sort }))
        const more = await feed(feedSchema.parse({ sort, cursor: page.next }))
        assert.equal(new Set([...page.rows, ...more.rows].map((r) => r.event.id)).size, 11)
        assert.equal(more.next, null)
      }
    } finally {
      await pool.end()
      await control`DROP DATABASE ${control(name)}`
      await control.end()
    }
  },
)
