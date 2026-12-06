CREATE TABLE "ml_credenciais" (
	"id" integer PRIMARY KEY NOT NULL,
	"ml_user_id" varchar(80) NOT NULL,
	"ml_nickname" varchar(120),
	"access_token_enc" text NOT NULL,
	"refresh_token_enc" text NOT NULL,
	"access_expires_at" timestamp with time zone NOT NULL,
	"refresh_expires_at" timestamp with time zone,
	"scope" varchar(200),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ml_credenciais_singleton" CHECK ("ml_credenciais"."id" = 1),
	CONSTRAINT "ml_credenciais_tokens_nonempty" CHECK (btrim("ml_credenciais"."access_token_enc") <> '' and btrim("ml_credenciais"."refresh_token_enc") <> ''),
	CONSTRAINT "ml_credenciais_user_nonempty" CHECK (btrim("ml_credenciais"."ml_user_id") <> ''),
	CONSTRAINT "ml_credenciais_dates" CHECK ("ml_credenciais"."updated_at" >= "ml_credenciais"."created_at")
);
--> statement-breakpoint
ALTER TABLE "offers" ADD COLUMN "external_provider" varchar(40);--> statement-breakpoint
ALTER TABLE "offers" ADD COLUMN "external_product_id" varchar(80);