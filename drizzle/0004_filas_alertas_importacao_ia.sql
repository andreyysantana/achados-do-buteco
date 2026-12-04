CREATE TYPE "public"."import_job_status" AS ENUM('queued', 'running', 'needs_review', 'applied', 'rejected', 'failed');--> statement-breakpoint
CREATE TYPE "public"."price_alert_status" AS ENUM('active', 'triggered', 'cancelled');--> statement-breakpoint
CREATE TABLE "import_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"requested_by" text,
	"canonical_url" varchar(2048) NOT NULL,
	"status" "import_job_status" DEFAULT 'queued' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"lease_token" uuid,
	"lease_expires_at" timestamp with time zone,
	"candidate" jsonb,
	"error_code" varchar(80),
	"product_id" uuid,
	"offer_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	CONSTRAINT "import_jobs_url_nonempty" CHECK ("import_jobs"."canonical_url" ~ '[^[:space:]]'),
	CONSTRAINT "import_jobs_attempts_range" CHECK ("import_jobs"."attempts" between 0 and 3),
	CONSTRAINT "import_jobs_lease_fields" CHECK (("import_jobs"."status" = 'running') = ("import_jobs"."lease_token" is not null)
    and ("import_jobs"."status" = 'running') = ("import_jobs"."lease_expires_at" is not null)),
	CONSTRAINT "import_jobs_error_fields" CHECK (("import_jobs"."status" = 'failed') = ("import_jobs"."error_code" is not null)
    and "import_jobs"."error_code" ~ '^[A-Z][A-Z0-9_]*$'),
	CONSTRAINT "import_jobs_dates" CHECK (("import_jobs"."status" in ('applied', 'rejected', 'failed')) = ("import_jobs"."finished_at" is not null)
    and ("import_jobs"."finished_at" is null or "import_jobs"."finished_at" >= "import_jobs"."created_at") and "import_jobs"."updated_at" >= "import_jobs"."created_at"),
	CONSTRAINT "import_jobs_candidate_fields" CHECK (("import_jobs"."status" <> 'needs_review' or "import_jobs"."candidate" is not null)
    and ("import_jobs"."candidate" is null or jsonb_typeof("import_jobs"."candidate") = 'object')),
	CONSTRAINT "import_jobs_result_fields" CHECK (("import_jobs"."status" = 'applied') = ("import_jobs"."product_id" is not null)
    and ("import_jobs"."offer_id" is null or "import_jobs"."status" = 'applied'))
);
--> statement-breakpoint
CREATE TABLE "price_alerts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"variant_id" uuid NOT NULL,
	"target_cents" integer NOT NULL,
	"status" "price_alert_status" DEFAULT 'active' NOT NULL,
	"triggered_observation_id" uuid,
	"triggered_at" timestamp with time zone,
	"read_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "price_alerts_target_positive" CHECK ("price_alerts"."target_cents" > 0),
	CONSTRAINT "price_alerts_state_fields" CHECK (("price_alerts"."status" = 'triggered') = ("price_alerts"."triggered_at" is not null)
    and ("price_alerts"."status" = 'cancelled') = ("price_alerts"."cancelled_at" is not null)
    and ("price_alerts"."status" = 'triggered' or ("price_alerts"."triggered_observation_id" is null and "price_alerts"."read_at" is null))),
	CONSTRAINT "price_alerts_dates" CHECK ("price_alerts"."updated_at" >= "price_alerts"."created_at"
    and ("price_alerts"."triggered_at" is null or "price_alerts"."triggered_at" >= "price_alerts"."created_at")
    and ("price_alerts"."cancelled_at" is null or "price_alerts"."cancelled_at" >= "price_alerts"."created_at")
    and ("price_alerts"."read_at" is null or "price_alerts"."read_at" >= "price_alerts"."triggered_at"))
);
--> statement-breakpoint
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_requested_by_user_id_fk" FOREIGN KEY ("requested_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_offer_id_offers_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."offers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_alerts" ADD CONSTRAINT "price_alerts_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_alerts" ADD CONSTRAINT "price_alerts_variant_id_product_variants_id_fk" FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_alerts" ADD CONSTRAINT "price_alerts_triggered_observation_id_price_observations_id_fk" FOREIGN KEY ("triggered_observation_id") REFERENCES "public"."price_observations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "import_jobs_open_url_uidx" ON "import_jobs" USING btree ("store_id","canonical_url") WHERE "import_jobs"."status" in ('queued', 'running', 'needs_review');--> statement-breakpoint
CREATE INDEX "import_jobs_queue_idx" ON "import_jobs" USING btree ("next_attempt_at","id") WHERE "import_jobs"."status" = 'queued';--> statement-breakpoint
CREATE INDEX "import_jobs_lease_idx" ON "import_jobs" USING btree ("lease_expires_at","id") WHERE "import_jobs"."status" = 'running';--> statement-breakpoint
CREATE INDEX "import_jobs_status_created_idx" ON "import_jobs" USING btree ("status","created_at" DESC NULLS LAST,"id");--> statement-breakpoint
CREATE UNIQUE INDEX "price_alerts_active_uidx" ON "price_alerts" USING btree ("user_id","variant_id") WHERE "price_alerts"."status" = 'active';--> statement-breakpoint
CREATE INDEX "price_alerts_trigger_idx" ON "price_alerts" USING btree ("variant_id","target_cents","id") WHERE "price_alerts"."status" = 'active';--> statement-breakpoint
CREATE INDEX "price_alerts_user_feed_idx" ON "price_alerts" USING btree ("user_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "price_alerts_observation_idx" ON "price_alerts" USING btree ("triggered_observation_id") WHERE "price_alerts"."triggered_observation_id" is not null;--> statement-breakpoint
CREATE INDEX "offers_price_check_idx" ON "offers" USING btree (coalesce("last_checked_at", '-infinity'::timestamptz),"id") WHERE "offers"."status" = 'active';--> statement-breakpoint
CREATE INDEX "price_observations_source_series_idx" ON "price_observations" USING btree ("offer_id","currency","conditions","source_reference","observed_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "products_tags_gin_idx" ON "products" USING gin ("tags");