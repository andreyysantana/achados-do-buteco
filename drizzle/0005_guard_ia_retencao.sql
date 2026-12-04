CREATE TABLE "ia_guard" (
	"id" integer PRIMARY KEY NOT NULL,
	"hour" timestamp with time zone NOT NULL,
	"day" timestamp with time zone NOT NULL,
	"hourly_requests" integer DEFAULT 0 NOT NULL,
	"daily_requests" integer DEFAULT 0 NOT NULL,
	"hourly_units" integer DEFAULT 0 NOT NULL,
	"failures" integer DEFAULT 0 NOT NULL,
	"open_until" timestamp with time zone,
	"generation" uuid DEFAULT gen_random_uuid() NOT NULL,
	CONSTRAINT "ia_guard_singleton" CHECK ("ia_guard"."id" = 1)
);
--> statement-breakpoint
ALTER TABLE "import_jobs" ADD COLUMN "retention_days" integer DEFAULT 30 NOT NULL;--> statement-breakpoint
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_retention_days" CHECK ("import_jobs"."retention_days" between 1 and 30);