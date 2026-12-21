CREATE TYPE "public"."attendance" AS ENUM('REGISTERED', 'WAITLISTED', 'CANCELLED', 'CHECKED_IN');--> statement-breakpoint
CREATE TYPE "public"."point_category" AS ENUM('PARTICIPATION', 'ORGANIZER');--> statement-breakpoint
CREATE TYPE "public"."review_status" AS ENUM('PENDING_REVIEW', 'APPROVED', 'REJECTED');--> statement-breakpoint
CREATE TYPE "public"."role" AS ENUM('STUDENT', 'ORGANIZER', 'FACULTY_ADMIN');--> statement-breakpoint
CREATE TABLE "event_comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"body" text NOT NULL,
	"is_hidden" boolean DEFAULT false NOT NULL,
	"reported" boolean DEFAULT false NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "event_tags" (
	"event_id" uuid NOT NULL,
	"tag_id" uuid NOT NULL,
	CONSTRAINT "event_tags_event_id_tag_id_pk" PRIMARY KEY("event_id","tag_id")
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"creator_id" uuid NOT NULL,
	"title" text NOT NULL,
	"summary" text NOT NULL,
	"description" text NOT NULL,
	"club" text NOT NULL,
	"faculty" text NOT NULL,
	"location" text NOT NULL,
	"starts_at" timestamp (3) with time zone NOT NULL,
	"ends_at" timestamp (3) with time zone NOT NULL,
	"cover_image_url" text NOT NULL,
	"point_category" "point_category" NOT NULL,
	"points_awarded" integer NOT NULL,
	"requires_registration" boolean DEFAULT true NOT NULL,
	"capacity" integer,
	"registration_deadline" timestamp (3) with time zone,
	"status" "review_status" DEFAULT 'PENDING_REVIEW' NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"occupied" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "seat_bounds" CHECK ("events"."occupied" >= 0 and ("events"."capacity" is null or ("events"."capacity">0 and "events"."occupied" <= "events"."capacity"))),
	CONSTRAINT "valid_schedule" CHECK ("events"."starts_at"<"events"."ends_at" and "events"."points_awarded" > 0 and ("events"."registration_deadline" is null or "events"."registration_deadline" <= "events"."starts_at"))
);
--> statement-breakpoint
CREATE TABLE "point_ledger" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"category" "point_category" NOT NULL,
	"points" integer NOT NULL,
	"reason" text NOT NULL,
	"awarded_by_id" uuid NOT NULL,
	"idempotency_key" uuid NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "point_ledger_idempotency_key_unique" UNIQUE("idempotency_key"),
	CONSTRAINT "nonzero" CHECK ("point_ledger"."points"<>0)
);
--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"key" text PRIMARY KEY NOT NULL,
	"hits" integer NOT NULL,
	"expires" timestamp (3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "registrations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"status" "attendance" NOT NULL,
	"checked_in_at" timestamp (3) with time zone,
	"check_in_code" text DEFAULT upper(substr(replace(gen_random_uuid()::text,'-',''),1,12)) NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"queued_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "registrations_check_in_code_unique" UNIQUE("check_in_code"),
	CONSTRAINT "check_in_date" CHECK (("registrations"."status"='CHECKED_IN')=("registrations"."checked_in_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "saved_events" (
	"user_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	CONSTRAINT "saved_events_user_id_event_id_pk" PRIMARY KEY("user_id","event_id")
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"minimum" integer DEFAULT 3 NOT NULL,
	"auto_approve" boolean DEFAULT false NOT NULL,
	CONSTRAINT "valid_minimum" CHECK ("settings"."minimum" between 1 and 100 and "settings"."id"=1)
);
--> statement-breakpoint
CREATE TABLE "tags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	CONSTRAINT "tags_name_unique" UNIQUE("name")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"name" text NOT NULL,
	"student_id" text,
	"faculty" text NOT NULL,
	"year" integer,
	"role" "role" DEFAULT 'STUDENT' NOT NULL,
	"password_hash" text,
	"avatar" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "users_student_id_unique" UNIQUE("student_id")
);
--> statement-breakpoint
ALTER TABLE "event_comments" ADD CONSTRAINT "event_comments_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_comments" ADD CONSTRAINT "event_comments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_tags" ADD CONSTRAINT "event_tags_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_tags" ADD CONSTRAINT "event_tags_tag_id_tags_id_fk" FOREIGN KEY ("tag_id") REFERENCES "public"."tags"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_creator_id_users_id_fk" FOREIGN KEY ("creator_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "point_ledger" ADD CONSTRAINT "point_ledger_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "point_ledger" ADD CONSTRAINT "point_ledger_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "point_ledger" ADD CONSTRAINT "point_ledger_awarded_by_id_users_id_fk" FOREIGN KEY ("awarded_by_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registrations" ADD CONSTRAINT "registrations_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "registrations" ADD CONSTRAINT "registrations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_events" ADD CONSTRAINT "saved_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "saved_events" ADD CONSTRAINT "saved_events_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_thread" ON "event_comments" USING btree ("event_id","created_at");--> statement-breakpoint
CREATE INDEX "report_queue" ON "event_comments" USING btree ("reported","is_hidden");--> statement-breakpoint
CREATE INDEX "tag_events" ON "event_tags" USING btree ("tag_id","event_id");--> statement-breakpoint
CREATE INDEX "feed_time" ON "events" USING btree ("status","starts_at","id");--> statement-breakpoint
CREATE INDEX "category_time" ON "events" USING btree ("point_category","starts_at");--> statement-breakpoint
CREATE INDEX "feed_popular" ON "events" USING btree ("status","occupied","id");--> statement-breakpoint
CREATE INDEX "feed_points" ON "events" USING btree ("status","points_awarded","id");--> statement-breakpoint
CREATE INDEX "feed_newest" ON "events" USING btree ("status","created_at","id");--> statement-breakpoint
CREATE INDEX "creator_time" ON "events" USING btree ("creator_id","created_at");--> statement-breakpoint
CREATE INDEX "student_awards" ON "point_ledger" USING btree ("user_id","category","event_id");--> statement-breakpoint
CREATE INDEX "event_awards" ON "point_ledger" USING btree ("event_id","user_id");--> statement-breakpoint
CREATE INDEX "expiry" ON "rate_limits" USING btree ("expires");--> statement-breakpoint
CREATE UNIQUE INDEX "one_registration" ON "registrations" USING btree ("event_id","user_id");--> statement-breakpoint
CREATE INDEX "waitlist_fifo" ON "registrations" USING btree ("event_id","status","queued_at","id");--> statement-breakpoint
CREATE INDEX "user_schedule" ON "registrations" USING btree ("user_id","status","event_id");
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pg_trgm;
--> statement-breakpoint
CREATE INDEX event_search ON events USING gin
  ((title || ' ' || summary || ' ' || description || ' ' || club || ' ' || location) gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX tag_search ON tags USING gin (name gin_trgm_ops);
--> statement-breakpoint
INSERT INTO settings DEFAULT VALUES;
--> statement-breakpoint
CREATE FUNCTION sync_seats() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP <> 'INSERT' AND OLD.status IN ('REGISTERED','CHECKED_IN') THEN
    UPDATE events SET occupied = occupied - 1 WHERE id = OLD.event_id;
  END IF;
  IF TG_OP <> 'DELETE' AND NEW.status IN ('REGISTERED','CHECKED_IN') THEN
    UPDATE events SET occupied = occupied + 1 WHERE id = NEW.event_id;
  END IF;
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE TRIGGER maintain_occupancy AFTER INSERT OR DELETE OR UPDATE OF status,event_id
  ON registrations FOR EACH ROW EXECUTE FUNCTION sync_seats();
--> statement-breakpoint
CREATE FUNCTION protect_ledger() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Point ledger is append-only';
END $$;
--> statement-breakpoint
CREATE TRIGGER immutable_entries BEFORE UPDATE OR DELETE OR TRUNCATE ON point_ledger
  FOR EACH STATEMENT EXECUTE FUNCTION protect_ledger();
