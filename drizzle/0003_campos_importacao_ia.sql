CREATE TYPE "public"."offer_availability" AS ENUM('unknown', 'in_stock', 'out_of_stock');--> statement-breakpoint
ALTER TABLE "offers" ADD COLUMN "coupon_code" varchar(80);--> statement-breakpoint
ALTER TABLE "offers" ADD COLUMN "coupon_note" varchar(500);--> statement-breakpoint
ALTER TABLE "offers" ADD COLUMN "coupon_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "offers" ADD COLUMN "installments_max" integer;--> statement-breakpoint
ALTER TABLE "offers" ADD COLUMN "installment_cents" integer;--> statement-breakpoint
ALTER TABLE "offers" ADD COLUMN "availability" "offer_availability" DEFAULT 'unknown' NOT NULL;--> statement-breakpoint
ALTER TABLE "offers" ADD COLUMN "last_checked_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "price_observations" ADD COLUMN "availability" "offer_availability" DEFAULT 'unknown' NOT NULL;--> statement-breakpoint
ALTER TABLE "price_observations" ADD COLUMN "installments" jsonb;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "specs" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "pros" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "contras" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "checks" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "tags" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "products" ADD COLUMN "editorial_summary" varchar(1000);--> statement-breakpoint
ALTER TABLE "offers" ADD CONSTRAINT "offers_coupon_fields" CHECK (("offers"."coupon_code" is null or "offers"."coupon_code" ~ '[^[:space:]]')
      and ("offers"."coupon_note" is null or "offers"."coupon_note" ~ '[^[:space:]]')
      and ("offers"."coupon_expires_at" is null or "offers"."coupon_code" is not null));--> statement-breakpoint
ALTER TABLE "offers" ADD CONSTRAINT "offers_installments_pair" CHECK (("offers"."installments_max" is null and "offers"."installment_cents" is null)
      or ("offers"."installments_max" is not null and "offers"."installment_cents" is not null
        and "offers"."installments_max" between 2 and 120 and "offers"."installment_cents" > 0));--> statement-breakpoint
ALTER TABLE "offers" ADD CONSTRAINT "offers_snapshot_fields" CHECK ("offers"."last_checked_at" is not null or
      ("offers"."availability" = 'unknown' and "offers"."installments_max" is null and "offers"."installment_cents" is null));--> statement-breakpoint
ALTER TABLE "price_observations" ADD CONSTRAINT "price_observations_installments_shape" CHECK ("price_observations"."installments" is null or (
      jsonb_typeof("price_observations"."installments") = 'object' and "price_observations"."installments" ?& array['max', 'installmentCents']
      and jsonb_array_length(jsonb_path_query_array("price_observations"."installments", '$.keyvalue()')) = 2
      and jsonb_path_exists("price_observations"."installments", '$ ? (
        @.max.type() == "number" && @.max >= 2 && @.max <= 120 && @.max == @.max.floor() &&
        @.installmentCents.type() == "number" && @.installmentCents >= 1 &&
        @.installmentCents <= 2147483647 && @.installmentCents == @.installmentCents.floor())')
    ));--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_specs_shape" CHECK (jsonb_typeof("products"."specs") = 'object'
      and jsonb_array_length(jsonb_path_query_array("products"."specs", '$.keyvalue()')) <= 40
      and not jsonb_path_exists("products"."specs", '$.keyvalue() ? (@.value.type() != "string")'));--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_pros_shape" CHECK (coalesce(array_ndims("products"."pros"), 1) = 1
        and cardinality("products"."pros") <= 12
        and not jsonb_path_exists(to_jsonb("products"."pros"), '$[*] ? (@ == null || @ like_regex "(^[[:space:]]|[[:space:]]$|^$)")'));--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_contras_shape" CHECK (coalesce(array_ndims("products"."contras"), 1) = 1
        and cardinality("products"."contras") <= 12
        and not jsonb_path_exists(to_jsonb("products"."contras"), '$[*] ? (@ == null || @ like_regex "(^[[:space:]]|[[:space:]]$|^$)")'));--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_checks_shape" CHECK (coalesce(array_ndims("products"."checks"), 1) = 1
        and cardinality("products"."checks") <= 12
        and not jsonb_path_exists(to_jsonb("products"."checks"), '$[*] ? (@ == null || @ like_regex "(^[[:space:]]|[[:space:]]$|^$)")'));--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_tags_shape" CHECK (coalesce(array_ndims("products"."tags"), 1) = 1
        and cardinality("products"."tags") <= 12
        and not jsonb_path_exists(to_jsonb("products"."tags"), '$[*] ? (@ == null || @ like_regex "(^[[:space:]]|[[:space:]]$|^$)")'));--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_editorial_summary_nonempty" CHECK ("products"."editorial_summary" ~ '[^[:space:]]');