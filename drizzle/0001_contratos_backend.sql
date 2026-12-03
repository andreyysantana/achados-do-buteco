ALTER TABLE "price_observations" DROP CONSTRAINT "price_observations_offer_id_offers_id_fk";
--> statement-breakpoint
ALTER TABLE "product_suggestions" DROP CONSTRAINT "product_suggestions_reviewer_id_user_id_fk";
--> statement-breakpoint
DROP INDEX "offers_affiliate_url_unique";--> statement-breakpoint
DROP INDEX "moderation_events_entity_idx";--> statement-breakpoint
DROP INDEX "price_observations_identity_unique";--> statement-breakpoint
ALTER TABLE "guide_products" ALTER COLUMN "position" SET DEFAULT 1;--> statement-breakpoint
ALTER TABLE "offer_click_counts" ALTER COLUMN "total" SET DATA TYPE bigint;--> statement-breakpoint
ALTER TABLE "offer_click_counts" ALTER COLUMN "total" SET DEFAULT 0;--> statement-breakpoint
ALTER TABLE "guides" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "guides" ADD COLUMN "featured" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "moderation_events" ADD COLUMN "reason" text;--> statement-breakpoint
ALTER TABLE "offer_reports" ADD COLUMN "reviewer_id" text;--> statement-breakpoint
ALTER TABLE "offer_reports" ADD COLUMN "reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "offers" ADD COLUMN "affiliate_label" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "offers" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "price_observations" ADD COLUMN "source_record_id" text;--> statement-breakpoint
UPDATE "price_observations" SET "source_record_id" = CASE
  WHEN "source_reference" = 'seed-demo' AND "observed_at" = '2026-01-05T12:00:00Z' THEN 'demo-1'
  WHEN "source_reference" = 'seed-demo' AND "observed_at" = '2026-02-05T12:00:00Z' THEN 'demo-2'
  WHEN "source_reference" = 'seed-demo' AND "observed_at" = '2026-03-05T12:00:00Z' THEN 'demo-3'
  ELSE 'legacy:' || "id"::text END;--> statement-breakpoint
ALTER TABLE "price_observations" ALTER COLUMN "source_record_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "price_observations" ADD COLUMN "shipping_cents" integer;--> statement-breakpoint
ALTER TABLE "product_suggestions" ADD COLUMN "reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "image_license" text;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "stores" ADD COLUMN "price_policy" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "offer_reports" ADD CONSTRAINT "offer_reports_reviewer_id_user_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "price_observations" ADD CONSTRAINT "price_observations_offer_id_offers_id_fk" FOREIGN KEY ("offer_id") REFERENCES "public"."offers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "product_suggestions" ADD CONSTRAINT "product_suggestions_reviewer_id_user_id_fk" FOREIGN KEY ("reviewer_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "account_provider_identity_unique" ON "account" USING btree ("provider_id","account_id");--> statement-breakpoint
CREATE INDEX "categories_order_idx" ON "categories" USING btree ("sort_order","id");--> statement-breakpoint
CREATE INDEX "favorites_user_created_idx" ON "favorites" USING btree ("user_id","created_at");--> statement-breakpoint
WITH ordered AS (SELECT "id", row_number() OVER (PARTITION BY "guide_id" ORDER BY "position", "id") AS n FROM "guide_products")
UPDATE "guide_products" SET "position" = ordered.n FROM ordered WHERE "guide_products"."id" = ordered."id";--> statement-breakpoint
CREATE UNIQUE INDEX "guide_products_position_unique" ON "guide_products" USING btree ("guide_id","position");--> statement-breakpoint
CREATE INDEX "guide_products_product_idx" ON "guide_products" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "guides_publication_idx" ON "guides" USING btree ("status","published_at","id");--> statement-breakpoint
CREATE UNIQUE INDEX "guides_featured_unique" ON "guides" USING btree ("featured") WHERE "guides"."featured" = true;--> statement-breakpoint
CREATE INDEX "offer_click_counts_day_idx" ON "offer_click_counts" USING btree ("day");--> statement-breakpoint
CREATE UNIQUE INDEX "offer_reports_pending_unique" ON "offer_reports" USING btree ("author_id","offer_id") WHERE "offer_reports"."status" in ('open', 'reviewing');--> statement-breakpoint
CREATE INDEX "offer_reports_queue_idx" ON "offer_reports" USING btree ("status","offer_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "offers_comparison_unique" ON "offers" USING btree ("store_id","listing_id","variant_id",coalesce("seller", ''));--> statement-breakpoint
CREATE INDEX "offers_variant_status_idx" ON "offers" USING btree ("variant_id","status");--> statement-breakpoint
CREATE INDEX "offers_store_status_idx" ON "offers" USING btree ("store_id","status");--> statement-breakpoint
CREATE INDEX "price_observations_comparison_idx" ON "price_observations" USING btree ("offer_id","currency","conditions","observed_at");--> statement-breakpoint
CREATE INDEX "product_suggestions_author_created_idx" ON "product_suggestions" USING btree ("author_id","created_at");--> statement-breakpoint
CREATE INDEX "product_suggestions_queue_idx" ON "product_suggestions" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "products_publication_idx" ON "products" USING btree ("status","published_at","id");--> statement-breakpoint
CREATE INDEX "products_category_status_idx" ON "products" USING btree ("category_id","status");--> statement-breakpoint
CREATE INDEX "moderation_events_entity_idx" ON "moderation_events" USING btree ("entity_type","entity_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "price_observations_identity_unique" ON "price_observations" USING btree ("offer_id","source_reference","source_record_id");--> statement-breakpoint
ALTER TABLE "guide_products" ADD CONSTRAINT "guide_products_position_positive" CHECK ("guide_products"."position" > 0);--> statement-breakpoint
ALTER TABLE "guides" ADD CONSTRAINT "guides_version_and_featured" CHECK ("guides"."version" > 0 and (not "guides"."featured" or "guides"."status" = 'published'));--> statement-breakpoint
ALTER TABLE "offer_click_counts" ADD CONSTRAINT "offer_click_counts_nonnegative" CHECK ("offer_click_counts"."total" >= 0);--> statement-breakpoint
ALTER TABLE "offers" ADD CONSTRAINT "offers_version_positive" CHECK ("offers"."version" > 0);--> statement-breakpoint
ALTER TABLE "offers" ADD CONSTRAINT "offers_seller_nonempty" CHECK ("offers"."seller" <> '');--> statement-breakpoint
ALTER TABLE "offers" ADD CONSTRAINT "offers_lifecycle_dates" CHECK (("offers"."status" = 'ended') = ("offers"."ended_at" is not null) and ("offers"."status" = 'draft') = ("offers"."published_at" is null));--> statement-breakpoint
ALTER TABLE "price_observations" ADD CONSTRAINT "price_observations_amounts" CHECK ("price_observations"."amount_cents" > 0 and "price_observations"."shipping_cents" >= 0);--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_version_positive" CHECK ("products"."version" > 0);
