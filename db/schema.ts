import { sql } from "drizzle-orm"
import {
  pgTable,
  pgEnum,
  text,
  uuid,
  integer,
  timestamp,
  boolean,
  index,
  uniqueIndex,
  primaryKey,
  check,
  customType,
} from "drizzle-orm/pg-core"

export const role = pgEnum("role", ["STUDENT", "ORGANIZER", "FACULTY_ADMIN"])
export const category = pgEnum("point_category", ["PARTICIPATION", "ORGANIZER"])
export const review = pgEnum("review_status", ["PENDING_REVIEW", "APPROVED", "REJECTED"])
export const attendance = pgEnum("attendance", ["REGISTERED", "WAITLISTED", "CANCELLED", "CHECKED_IN"])
const id = () => uuid("id").primaryKey().defaultRandom()
const time = (key: string) => timestamp(key, { withTimezone: true, precision: 3 })
const created = () => time("created_at").notNull().defaultNow()

export const users = pgTable("users", {
  id: id(),
  email: text("email").unique().notNull(),
  name: text("name").notNull(),
  studentId: text("student_id").unique(),
  faculty: text("faculty").notNull(),
  year: integer("year"),
  role: role("role").default("STUDENT").notNull(),
  passwordHash: text("password_hash"),
  avatar: text("avatar"),
  createdAt: created(),
})
const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" })
export const covers = pgTable("event_covers", {
  id: id(),
  ownerId: uuid("owner_id")
    .notNull()
    .references(() => users.id),
  webp: bytea("webp").notNull(),
  createdAt: created(),
})
export const events = pgTable(
  "events",
  {
    id: id(),
    creatorId: uuid("creator_id")
      .notNull()
      .references(() => users.id),
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    description: text("description").notNull(),
    club: text("club").notNull(),
    faculty: text("faculty").notNull(),
    location: text("location").notNull(),
    startsAt: time("starts_at").notNull(),
    endsAt: time("ends_at").notNull(),
    coverImageUrl: text("cover_image_url").notNull(),
    pointCategory: category("point_category").notNull(),
    pointsAwarded: integer("points_awarded").notNull(),
    requiresRegistration: boolean("requires_registration").notNull().default(true),
    capacity: integer("capacity"),
    registrationDeadline: time("registration_deadline"),
    status: review("status").notNull().default("PENDING_REVIEW"),
    createdAt: created(),
    // A derived count for indexed popularity sorting. Only a registration trigger writes it.
    occupied: integer("occupied").notNull().default(0),
  },
  (t) => [
    index("feed_time").on(t.status, t.startsAt, t.id),
    index("category_time").on(t.pointCategory, t.startsAt),
    index("feed_popular").on(t.status, t.occupied, t.id),
    index("feed_points").on(t.status, t.pointsAwarded, t.id),
    index("feed_newest").on(t.status, t.createdAt, t.id),
    index("creator_time").on(t.creatorId, t.createdAt),
    check(
      "seat_bounds",
      sql`${t.occupied} >= 0 and (${t.capacity} is null or (${t.capacity}>0 and ${t.occupied} <= ${t.capacity}))`,
    ),
    check(
      "valid_schedule",
      sql`${t.startsAt}<${t.endsAt} and ${t.pointsAwarded} > 0 and (${t.registrationDeadline} is null or ${t.registrationDeadline} <= ${t.startsAt})`,
    ),
  ],
)
const eventId = () =>
  uuid("event_id")
    .notNull()
    .references(() => events.id)
const userId = () =>
  uuid("user_id")
    .notNull()
    .references(() => users.id)
export const tags = pgTable("tags", { id: id(), name: text("name").unique().notNull() })
export const eventTags = pgTable(
  "event_tags",
  {
    eventId: eventId(),
    tagId: uuid("tag_id")
      .notNull()
      .references(() => tags.id),
  },
  (t) => [primaryKey({ columns: [t.eventId, t.tagId] }), index("tag_events").on(t.tagId, t.eventId)],
)
export const registrations = pgTable(
  "registrations",
  {
    id: id(),
    eventId: eventId(),
    userId: userId(),
    status: attendance("status").notNull(),
    checkedInAt: time("checked_in_at"),
    code: text("check_in_code")
      .default(sql`upper(substr(replace(gen_random_uuid()::text,'-',''),1,12))`)
      .notNull()
      .unique(),
    createdAt: created(),
    queuedAt: time("queued_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("one_registration").on(t.eventId, t.userId),
    index("waitlist_fifo").on(t.eventId, t.status, t.queuedAt, t.id),
    index("user_schedule").on(t.userId, t.status, t.eventId),
    check("check_in_date", sql`(${t.status}='CHECKED_IN')=(${t.checkedInAt} is not null)`),
  ],
)
export const checkinRequests = pgTable("checkin_requests", {
  key: uuid("idempotency_key").primaryKey(),
  registrationId: uuid("registration_id")
    .notNull()
    .references(() => registrations.id),
  staffId: uuid("staff_id")
    .notNull()
    .references(() => users.id),
  present: boolean("present").notNull(),
  createdAt: created(),
})
export const ledger = pgTable(
  "point_ledger",
  {
    id: id(),
    eventId: eventId(),
    userId: userId(),
    category: category("category").notNull(),
    points: integer("points").notNull(),
    reason: text("reason").notNull(),
    awardedById: uuid("awarded_by_id")
      .notNull()
      .references(() => users.id),
    key: uuid("idempotency_key").unique().notNull(),
    createdAt: created(),
  },
  (t) => [
    index("student_awards").on(t.userId, t.category, t.eventId),
    index("event_awards").on(t.eventId, t.userId),
    check("nonzero", sql`${t.points}<>0`),
  ],
)
export const comments = pgTable(
  "event_comments",
  {
    id: id(),
    eventId: eventId(),
    userId: userId(),
    body: text("body").notNull(),
    isHidden: boolean("is_hidden").notNull().default(false),
    reported: boolean("reported").notNull().default(false),
    createdAt: created(),
  },
  (t) => [
    index("event_thread").on(t.eventId, t.createdAt),
    index("report_queue").on(t.reported, t.isHidden),
  ],
)
export const saved = pgTable("saved_events", { userId: userId(), eventId: eventId() }, (t) => [
  primaryKey({ columns: [t.userId, t.eventId] }),
])
export const settings = pgTable(
  "settings",
  {
    id: integer("id").primaryKey().default(1),
    minimum: integer("minimum").notNull().default(3),
    autoApprove: boolean("auto_approve").notNull().default(false),
  },
  (t) => [check("valid_minimum", sql`${t.minimum} between 1 and 100 and ${t.id}=1`)],
)
export const limits = pgTable(
  "rate_limits",
  { key: text("key").primaryKey(), hits: integer("hits").notNull(), expires: time("expires").notNull() },
  (t) => [index("expiry").on(t.expires)],
)
export type CampusEvent = typeof events.$inferSelect
export type Member = Pick<
  typeof users.$inferSelect,
  "id" | "name" | "role" | "email" | "faculty" | "year" | "studentId" | "avatar"
>
export type Registration = typeof registrations.$inferSelect
