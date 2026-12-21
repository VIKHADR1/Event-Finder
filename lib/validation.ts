import { z } from "zod"
export const categories = ["PARTICIPATION", "ORGANIZER"] as const
export const faculties = [
  "Arts & Humanities",
  "Business Administration",
  "Computer Science",
  "Engineering",
  "Environmental Science",
  "Medicine",
  "Science",
  "Software Engineering",
  "Student Affairs",
  "Student Union",
] as const
export const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(128),
})
export const signupSchema = credentialsSchema.extend({
  password: z.string().min(10).max(128),
  name: z.string().trim().min(2).max(80),
  faculty: z.enum(faculties),
  year: z.number().int().min(1).max(8),
})
export const maxBytes = 5 * 1024 * 1024
export const mediaSchema = z.object({
  type: z.enum(["image/jpeg", "image/png", "image/webp"]),
  size: z.number().int().positive().max(maxBytes),
})
const required = (min: number, max: number) => z.string().trim().min(min).max(max)
const iso = z.iso.datetime()
export const eventSchema = z
  .object({
    title: required(4, 100),
    summary: required(8, 220),
    description: required(12, 12000),
    club: required(2, 100),
    faculty: z.enum(faculties),
    location: required(2, 240),
    startsAt: iso,
    endsAt: iso,
    pointCategory: z.enum(categories),
    pointsAwarded: z.number().int().min(1).max(1000),
    requiresRegistration: z.boolean(),
    capacity: z.number().int().min(1).max(100000).nullable(),
    registrationDeadline: iso.nullable(),
    tags: z.array(required(1, 32).toLowerCase()).max(8),
    coverId: z.uuid().optional(),
  })
  .superRefine((v, c) => {
    const issue = (field: string, message: string) =>
      c.addIssue({ code: "custom", path: [field], message })
    if (Date.parse(v.startsAt) <= Date.now()) issue("startsAt", "Choose a future start time.")
    if (Date.parse(v.endsAt) <= Date.parse(v.startsAt))
      issue("endsAt", "End time must be after the start.")
    if (
      v.registrationDeadline &&
      (Date.parse(v.registrationDeadline) > Date.parse(v.startsAt) ||
        Date.parse(v.registrationDeadline) <= Date.now())
    )
      issue("registrationDeadline", "Deadline must be in the future and no later than the start.")
    if (!v.requiresRegistration && (v.capacity !== null || v.registrationDeadline !== null))
      issue("capacity", "Walk-ins cannot require advance registration.")
  })
const eventId = z.uuid()
export const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("rsvp"), eventId, join: z.boolean() }),
  z.object({ action: z.literal("save"), eventId, save: z.boolean() }),
  z
    .object({
      action: z.literal("attend"),
      eventId,
      registrationId: z.uuid().optional(),
      code: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-F0-9]{12}$/)
        .optional(),
      present: z.boolean(),
      key: z.uuid(),
    })
    .refine(
      (v) => Boolean(v.registrationId) !== Boolean(v.code),
      "Enter a check-in code or select a registration.",
    ),
  z.object({ action: z.literal("comment"), eventId, body: required(1, 1200) }),
  z.object({ action: z.literal("report"), commentId: z.uuid() }),
  z.object({ action: z.literal("moderate"), commentId: z.uuid(), hide: z.boolean() }),
  z.object({ action: z.literal("review"), eventId, approve: z.boolean() }),
  z.object({
    action: z.literal("settings"),
    minimum: z.number().int().min(1).max(100),
    autoApprove: z.boolean(),
  }),
  z.object({ action: z.literal("create"), event: eventSchema }),
  z.object({ action: z.literal("upload"), media: mediaSchema }),
  z.object({ action: z.literal("signup"), user: signupSchema }),
])
export type Action = z.infer<typeof actionSchema>
export const feedSchema = z.object({
  q: z.string().trim().max(100).catch(""),
  category: z.enum(categories).optional().catch(undefined),
  date: z.enum(["today", "week", "range", "upcoming"]).catch("upcoming"),
  from: z.iso.date().optional().catch(undefined),
  to: z.iso.date().optional().catch(undefined),
  faculty: z.enum(faculties).optional().catch(undefined),
  access: z.enum(["required", "open"]).optional().catch(undefined),
  availability: z.enum(["seats", "waitlist"]).optional().catch(undefined),
  sort: z.enum(["soonest", "points", "popular", "newest"]).catch("soonest"),
  cursor: z.string().max(250).optional().catch(undefined),
  saved: z.literal("1").optional().catch(undefined),
})
export type FeedFilters = z.infer<typeof feedSchema>
export const studentDomain = (email: string, domain: string) =>
  email.toLowerCase().endsWith("@" + domain.toLowerCase())
