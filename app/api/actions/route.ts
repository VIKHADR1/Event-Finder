import { eq, and } from "drizzle-orm"
import { hash } from "@node-rs/argon2"
import { current } from "@/auth"
import { db } from "@/db"
import { users, events, saved, comments, settings } from "@/db/schema"
import { actionSchema, studentDomain } from "@/lib/validation"
import { attendance, attachTags, config, Problem, requireAdmin, rsvp } from "@/lib/domain"
import { checkOrigin, failure } from "@/lib/http"
import { prepare, readCover } from "@/lib/media"
import { clientIp, rateLimit, domain } from "@/lib/limits"
import { isDemoEmail } from "@/lib/demo"

export async function POST(req: Request) {
  try {
    checkOrigin(req)
    if (
      req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
      Number(req.headers.get("content-length")) > 65000
    )
      throw new Problem("Expected a small JSON request.")
    const input = actionSchema.parse(await req.json())
    if (input.action === "signup") {
      if (process.env.DEMO_MODE !== "true") throw new Problem("Use your university account.", 403)
      const ip = clientIp(req.headers)
      await rateLimit("signup", ip, ip === "unknown" ? 120 : 8, 300)
      const { password, ...student } = input.user
      if (isDemoEmail(student.email)) throw new Problem("Email already in use.", 409)
      if (!studentDomain(student.email, domain)) throw new Problem("Use your @" + domain + " email.")
      const result = await db
        .insert(users)
        .values({ ...student, passwordHash: await hash(password) })
        .onConflictDoNothing()
        .returning({ id: users.id })
      if (!result.length) throw new Problem("Email already in use.", 409)
      return Response.json({ ok: true })
    }
    const user = await current()
    if (!user) throw new Problem("Sign in to continue.", 401, "LOGIN")
    const userId = user.id
    await rateLimit(
      input.action,
      userId,
      input.action === "rsvp"
        ? 30
        : input.action === "attend"
          ? 240
          : input.action === "create"
            ? 8
            : 45,
    )
    if (["save", "comment"].includes(input.action) && "eventId" in input) {
      const [event] = await db
        .select({ id: events.id })
        .from(events)
        .where(and(eq(events.id, input.eventId), eq(events.status, "APPROVED")))
      if (!event) throw new Problem("Event unavailable.", 404)
    }
    switch (input.action) {
      case "rsvp":
        return Response.json({ status: await rsvp(input.eventId, userId, input.join) })
      case "attend":
        await attendance(user, input)
        break
      case "save":
        if (input.save)
          await db.insert(saved).values({ eventId: input.eventId, userId }).onConflictDoNothing()
        else
          await db.delete(saved).where(and(eq(saved.userId, userId), eq(saved.eventId, input.eventId)))
        break
      case "comment":
        await db.insert(comments).values({ eventId: input.eventId, userId, body: input.body })
        break
      case "report":
        await db
          .update(comments)
          .set({ reported: true })
          .where(and(eq(comments.id, input.commentId), eq(comments.isHidden, false)))
        break
      case "moderate":
        requireAdmin(user)
        await db
          .update(comments)
          .set({ isHidden: input.hide, reported: false })
          .where(eq(comments.id, input.commentId))
        break
      case "review": {
        requireAdmin(user)
        const rows = await db
          .update(events)
          .set({ status: input.approve ? "APPROVED" : "REJECTED" })
          .where(and(eq(events.id, input.eventId), eq(events.status, "PENDING_REVIEW")))
          .returning({ id: events.id })
        if (!rows.length) throw new Problem("Already reviewed. Refresh the queue.", 409)
        break
      }
      case "settings":
        requireAdmin(user)
        await db
          .update(settings)
          .set({ minimum: input.minimum, autoApprove: input.autoApprove })
          .where(eq(settings.id, 1))
        break
      case "upload":
        return Response.json({ ...(await prepare(userId, input.media.type, input.media.size)), userId })
      case "create": {
        const { tags, coverId, startsAt, endsAt, registrationDeadline, ...fields } = input.event
        let coverImageUrl = "/photos/campus.jpg"
        if (coverId) {
          try {
            await readCover(userId, coverId)
          } catch {
            throw new Problem("Upload a valid cover photo.")
          }
          coverImageUrl = "/api/media/" + userId + "/" + coverId
        }
        const approved =
          user.role === "FACULTY_ADMIN" || (user.role === "ORGANIZER" && (await config()).autoApprove)
        const id = await db.transaction(async (tx) => {
          const [event] = await tx
            .insert(events)
            .values({
              ...fields,
              coverImageUrl,
              startsAt: new Date(startsAt),
              endsAt: new Date(endsAt),
              registrationDeadline: registrationDeadline ? new Date(registrationDeadline) : null,
              creatorId: userId,
              status: approved ? "APPROVED" : "PENDING_REVIEW",
            })
            .returning({ id: events.id })
          await attachTags(tx, event.id, tags)
          return event.id
        })
        return Response.json({ id }, { status: 201 })
      }
    }
    return Response.json({ ok: true })
  } catch (e) {
    return failure(e)
  }
}
