import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

// ---------------------------------------------------------------------------
// Better Auth - tabelas gerenciadas pela biblioteca de autenticacao
// ---------------------------------------------------------------------------

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    token: text("token").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_user_id_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamp("access_token_expires_at", {
      withTimezone: true,
    }),
    refreshTokenExpiresAt: timestamp("refresh_token_expires_at", {
      withTimezone: true,
    }),
    scope: text("scope"),
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("account_user_id_idx").on(table.userId), uniqueIndex("account_provider_identity_unique").on(table.providerId, table.accountId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

// ---------------------------------------------------------------------------
// Enums da aplicacao
// ---------------------------------------------------------------------------

export const productStatusEnum = pgEnum("product_status", [
  "draft",
  "published",
  "archived",
]);

export const guideStatusEnum = pgEnum("guide_status", [
  "draft",
  "published",
  "archived",
]);

export const offerStatusEnum = pgEnum("offer_status", [
  "draft",
  "active",
  "under_review",
  "ended",
]);

export const offerAvailabilityEnum = pgEnum("offer_availability", ["unknown", "in_stock", "out_of_stock"]);
export const importJobStatusEnum = pgEnum("import_job_status", ["queued", "running", "needs_review", "applied", "rejected", "failed"]);
export const priceAlertStatusEnum = pgEnum("price_alert_status", ["active", "triggered", "cancelled"]);

export const suggestionStatusEnum = pgEnum("suggestion_status", [
  "pending",
  "approved",
  "rejected",
]);

export const reportStatusEnum = pgEnum("report_status", [
  "open",
  "reviewing",
  "resolved",
  "dismissed",
]);

// ---------------------------------------------------------------------------
// Catalogo
// ---------------------------------------------------------------------------

export const categories = pgTable(
  "categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 160 }).notNull(),
    slug: varchar("slug", { length: 160 }).notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [uniqueIndex("categories_slug_unique").on(table.slug), index("categories_order_idx").on(table.sortOrder, table.id)],
);

export const products = pgTable(
  "products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    categoryId: uuid("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "restrict" }),
    title: varchar("title", { length: 240 }).notNull(),
    slug: varchar("slug", { length: 240 }).notNull(),
    recommendation: text("recommendation").notNull(),
    specs: jsonb("specs").$type<Record<string, string>>().notNull().default({}),
    pros: text("pros").array().notNull().default(sql`'{}'::text[]`),
    contras: text("contras").array().notNull().default(sql`'{}'::text[]`),
    checks: text("checks").array().notNull().default(sql`'{}'::text[]`),
    tags: text("tags").array().notNull().default(sql`'{}'::text[]`),
    editorialSummary: varchar("editorial_summary", { length: 1000 }),
    imageUrl: text("image_url"),
    imageLicense: text("image_license"),
    version: integer("version").notNull().default(1),
    status: productStatusEnum("status").notNull().default("draft"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("products_slug_unique").on(table.slug),
    index("products_category_id_idx").on(table.categoryId),
    index("products_status_idx").on(table.status),
    index("products_publication_idx").on(table.status, table.publishedAt, table.id),
    index("products_category_status_idx").on(table.categoryId, table.status),
    index("products_tags_gin_idx").using("gin", table.tags),
    check("products_version_positive", sql`${table.version} > 0`),
    check("products_editorial_state", sql`${table.status} in ('draft', 'published')`),
    check("products_image_license", sql`${table.imageUrl} is null or (${table.imageLicense} is not null and btrim(${table.imageLicense}) <> '')`),
    check("products_specs_shape", sql`jsonb_typeof(${table.specs}) = 'object'
      and jsonb_array_length(jsonb_path_query_array(${table.specs}, '$.keyvalue()')) <= 40
      and not jsonb_path_exists(${table.specs}, '$.keyvalue() ? (@.value.type() != "string")')`),
    ...([table.pros, table.contras, table.checks, table.tags]).map((column) =>
      check(`products_${column.name}_shape`, sql`coalesce(array_ndims(${column}), 1) = 1
        and cardinality(${column}) <= 12
        and not jsonb_path_exists(to_jsonb(${column}), '$[*] ? (@ == null || @ like_regex "(^[[:space:]]|[[:space:]]$|^$)")')`)),
    check("products_editorial_summary_nonempty", sql`${table.editorialSummary} ~ '[^[:space:]]'`),
  ],
);

export const productVariants = pgTable(
  "product_variants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 200 }).notNull(),
    attributes: jsonb("attributes").$type<Record<string, string>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("product_variants_product_id_idx").on(table.productId),
    uniqueIndex("product_variants_product_name_unique").on(
      table.productId,
      table.name,
    ),
  ],
);

export const stores = pgTable(
  "stores",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: varchar("name", { length: 160 }).notNull(),
    identifier: varchar("identifier", { length: 80 }).notNull(),
    isActive: boolean("is_active").notNull().default(true),
    urlRules: jsonb("url_rules")
      .$type<{ allowedHosts: string[] }>()
      .notNull()
      .default({ allowedHosts: [] }),
    pricePolicy: jsonb("price_policy").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [uniqueIndex("stores_identifier_unique").on(table.identifier)],
);

export const offers = pgTable(
  "offers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    variantId: uuid("variant_id")
      .notNull()
      .references(() => productVariants.id, { onDelete: "restrict" }),
    storeId: uuid("store_id")
      .notNull()
      .references(() => stores.id, { onDelete: "restrict" }),
    seller: varchar("seller", { length: 200 }),
    listingId: varchar("listing_id", { length: 200 }),
    affiliateUrl: text("affiliate_url").notNull(),
    affiliateLabel: text("affiliate_label").notNull().default(""),
    couponCode: varchar("coupon_code", { length: 80 }),
    couponNote: varchar("coupon_note", { length: 500 }),
    couponExpiresAt: timestamp("coupon_expires_at", { withTimezone: true }),
    installmentsMax: integer("installments_max"),
    installmentCents: integer("installment_cents"),
    availability: offerAvailabilityEnum("availability").notNull().default("unknown"),
    externalProvider: varchar("external_provider", { length: 40 }),
    externalProductId: varchar("external_product_id", { length: 80 }),
    lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
    version: integer("version").notNull().default(1),
    status: offerStatusEnum("status").notNull().default("draft"),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("offers_variant_id_idx").on(table.variantId),
    index("offers_store_id_idx").on(table.storeId),
    index("offers_status_idx").on(table.status),
    uniqueIndex("offers_comparison_unique").on(table.storeId, table.listingId, table.variantId, sql`coalesce(${table.seller}, '')`),
    index("offers_variant_status_idx").on(table.variantId, table.status),
    index("offers_store_status_idx").on(table.storeId, table.status),
    index("offers_price_check_idx").on(sql`coalesce(${table.lastCheckedAt}, '-infinity'::timestamptz)`, table.id).where(sql`${table.status} = 'active'`),
    check("offers_version_positive", sql`${table.version} > 0`),
    check("offers_seller_nonempty", sql`${table.seller} <> ''`),
    check("offers_listing_reference", sql`${table.listingId} is not null and btrim(${table.listingId}) <> ''`),
    check("offers_lifecycle_dates", sql`(${table.status} = 'ended') = (${table.endedAt} is not null) and (${table.status} = 'draft') = (${table.publishedAt} is null)`),
    check("offers_coupon_fields", sql`(${table.couponCode} is null or ${table.couponCode} ~ '[^[:space:]]')
      and (${table.couponNote} is null or ${table.couponNote} ~ '[^[:space:]]')
      and (${table.couponExpiresAt} is null or ${table.couponCode} is not null)`),
    check("offers_installments_pair", sql`(${table.installmentsMax} is null and ${table.installmentCents} is null)
      or (${table.installmentsMax} is not null and ${table.installmentCents} is not null
        and ${table.installmentsMax} between 2 and 120 and ${table.installmentCents} > 0)`),
    check("offers_snapshot_fields", sql`${table.lastCheckedAt} is not null or
      (${table.availability} = 'unknown' and ${table.installmentsMax} is null and ${table.installmentCents} is null)`),
  ],
);

export const priceObservations = pgTable(
  "price_observations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    offerId: uuid("offer_id")
      .notNull()
      .references(() => offers.id, { onDelete: "restrict" }),
    amountCents: integer("amount_cents").notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("BRL"),
    observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
    sourceReference: varchar("source_reference", { length: 200 }).notNull(),
    conditions: text("conditions"),
    sourceRecordId: text("source_record_id").notNull(),
    shippingCents: integer("shipping_cents"),
    availability: offerAvailabilityEnum("availability").notNull().default("unknown"),
    installments: jsonb("installments").$type<{ max: number; installmentCents: number }>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("price_observations_offer_observed_idx").on(
      table.offerId,
      table.observedAt,
    ),
    uniqueIndex("price_observations_identity_unique").on(
      table.offerId,
      table.sourceReference,
      table.sourceRecordId,
    ),
    index("price_observations_comparison_idx").on(table.offerId, table.currency, table.conditions, table.observedAt),
    index("price_observations_source_series_idx").on(table.offerId, table.currency, table.conditions, table.sourceReference, table.observedAt.desc(), table.id.desc()),
    check("price_observations_amounts", sql`${table.amountCents} > 0 and ${table.shippingCents} >= 0`),
    check("price_observations_installments_shape", sql`${table.installments} is null or (
      jsonb_typeof(${table.installments}) = 'object' and ${table.installments} ?& array['max', 'installmentCents']
      and jsonb_array_length(jsonb_path_query_array(${table.installments}, '$.keyvalue()')) = 2
      and jsonb_path_exists(${table.installments}, '$ ? (
        @.max.type() == "number" && @.max >= 2 && @.max <= 120 && @.max == @.max.floor() &&
        @.installmentCents.type() == "number" && @.installmentCents >= 1 &&
        @.installmentCents <= 2147483647 && @.installmentCents == @.installmentCents.floor())')
    )`),
  ],
);

// ---------------------------------------------------------------------------
// Mercado Livre (feature atras da flag ML_ENABLED)
// ---------------------------------------------------------------------------

// Linha unica trocavel: reconectar sobrescreve a mesma credencial atomicamente.
export const mlCredenciais = pgTable("ml_credenciais", {
  id: integer("id").primaryKey(),
  mlUserId: varchar("ml_user_id", { length: 80 }).notNull(),
  mlNickname: varchar("ml_nickname", { length: 120 }),
  accessTokenEnc: text("access_token_enc").notNull(),
  refreshTokenEnc: text("refresh_token_enc").notNull(),
  accessExpiresAt: timestamp("access_expires_at", { withTimezone: true }).notNull(),
  refreshExpiresAt: timestamp("refresh_expires_at", { withTimezone: true }),
  scope: varchar("scope", { length: 200 }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
}, (table) => [
  check("ml_credenciais_singleton", sql`${table.id} = 1`),
  check("ml_credenciais_tokens_nonempty", sql`btrim(${table.accessTokenEnc}) <> '' and btrim(${table.refreshTokenEnc}) <> ''`),
  check("ml_credenciais_user_nonempty", sql`btrim(${table.mlUserId}) <> ''`),
  check("ml_credenciais_dates", sql`${table.updatedAt} >= ${table.createdAt}`),
]);

// ---------------------------------------------------------------------------
// Importacao e alertas
// ---------------------------------------------------------------------------

// Um orçamento por instalação/banco, compartilhado entre réplicas.
export const iaGuard = pgTable("ia_guard", {
  id: integer("id").primaryKey(),
  hour: timestamp("hour", { withTimezone: true }).notNull(),
  day: timestamp("day", { withTimezone: true }).notNull(),
  hourlyRequests: integer("hourly_requests").notNull().default(0),
  dailyRequests: integer("daily_requests").notNull().default(0),
  hourlyUnits: integer("hourly_units").notNull().default(0),
  failures: integer("failures").notNull().default(0),
  openUntil: timestamp("open_until", { withTimezone: true }),
  generation: uuid("generation").notNull().defaultRandom(),
}, (t) => [check("ia_guard_singleton", sql`${t.id} = 1`)]);

export const importJobs = pgTable("import_jobs", {
  id: uuid("id").primaryKey().defaultRandom(),
  storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "restrict" }),
  requestedBy: text("requested_by").references(() => user.id, { onDelete: "set null" }),
  canonicalUrl: varchar("canonical_url", { length: 2048 }).notNull(),
  status: importJobStatusEnum("status").notNull().default("queued"),
  attempts: integer("attempts").notNull().default(0),
  nextAttemptAt: timestamp("next_attempt_at", { withTimezone: true }).notNull().defaultNow(),
  leaseToken: uuid("lease_token"),
  leaseExpiresAt: timestamp("lease_expires_at", { withTimezone: true }),
  candidate: jsonb("candidate").$type<import("../modules/ia/contratos").CandidatoImportacaoV1>(),
  retentionDays: integer("retention_days").notNull().default(30),
  errorCode: varchar("error_code", { length: 80 }),
  productId: uuid("product_id").references(() => products.id, { onDelete: "restrict" }),
  offerId: uuid("offer_id").references(() => offers.id, { onDelete: "restrict" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
}, (table) => [
  uniqueIndex("import_jobs_open_url_uidx").on(table.storeId, table.canonicalUrl).where(sql`${table.status} in ('queued', 'running', 'needs_review')`),
  index("import_jobs_queue_idx").on(table.nextAttemptAt, table.id).where(sql`${table.status} = 'queued'`),
  index("import_jobs_lease_idx").on(table.leaseExpiresAt, table.id).where(sql`${table.status} = 'running'`),
  index("import_jobs_status_created_idx").on(table.status, table.createdAt.desc(), table.id),
  check("import_jobs_url_nonempty", sql`${table.canonicalUrl} ~ '[^[:space:]]'`),
  check("import_jobs_attempts_range", sql`${table.attempts} between 0 and 3`),
  check("import_jobs_retention_days", sql`${table.retentionDays} between 1 and 30`),
  check("import_jobs_lease_fields", sql`(${table.status} = 'running') = (${table.leaseToken} is not null)
    and (${table.status} = 'running') = (${table.leaseExpiresAt} is not null)`),
  check("import_jobs_error_fields", sql`(${table.status} = 'failed') = (${table.errorCode} is not null)
    and ${table.errorCode} ~ '^[A-Z][A-Z0-9_]*$'`),
  check("import_jobs_dates", sql`(${table.status} in ('applied', 'rejected', 'failed')) = (${table.finishedAt} is not null)
    and (${table.finishedAt} is null or ${table.finishedAt} >= ${table.createdAt}) and ${table.updatedAt} >= ${table.createdAt}`),
  check("import_jobs_candidate_fields", sql`(${table.status} <> 'needs_review' or ${table.candidate} is not null)
    and (${table.candidate} is null or jsonb_typeof(${table.candidate}) = 'object')`),
  check("import_jobs_result_fields", sql`(${table.status} = 'applied') = (${table.productId} is not null)
    and (${table.offerId} is null or ${table.status} = 'applied')`),
]);

export const priceAlerts = pgTable("price_alerts", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  variantId: uuid("variant_id").notNull().references(() => productVariants.id, { onDelete: "restrict" }),
  targetCents: integer("target_cents").notNull(),
  status: priceAlertStatusEnum("status").notNull().default("active"),
  triggeredObservationId: uuid("triggered_observation_id").references(() => priceObservations.id, { onDelete: "set null" }),
  triggeredAt: timestamp("triggered_at", { withTimezone: true }),
  readAt: timestamp("read_at", { withTimezone: true }),
  cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  uniqueIndex("price_alerts_active_uidx").on(table.userId, table.variantId).where(sql`${table.status} = 'active'`),
  index("price_alerts_trigger_idx").on(table.variantId, table.targetCents, table.id).where(sql`${table.status} = 'active'`),
  index("price_alerts_user_feed_idx").on(table.userId, table.createdAt.desc(), table.id.desc()),
  index("price_alerts_observation_idx").on(table.triggeredObservationId).where(sql`${table.triggeredObservationId} is not null`),
  check("price_alerts_target_positive", sql`${table.targetCents} > 0`),
  check("price_alerts_state_fields", sql`(${table.status} = 'triggered') = (${table.triggeredAt} is not null)
    and (${table.status} = 'cancelled') = (${table.cancelledAt} is not null)
    and (${table.status} = 'triggered' or (${table.triggeredObservationId} is null and ${table.readAt} is null))`),
  check("price_alerts_dates", sql`${table.updatedAt} >= ${table.createdAt}
    and (${table.triggeredAt} is null or ${table.triggeredAt} >= ${table.createdAt})
    and (${table.cancelledAt} is null or ${table.cancelledAt} >= ${table.createdAt})
    and (${table.readAt} is null or ${table.readAt} >= ${table.triggeredAt})`),
]);

// ---------------------------------------------------------------------------
// Guias
// ---------------------------------------------------------------------------

export const guides = pgTable(
  "guides",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: varchar("title", { length: 240 }).notNull(),
    slug: varchar("slug", { length: 240 }).notNull(),
    summary: text("summary").notNull(),
    content: text("content").notNull(),
    status: guideStatusEnum("status").notNull().default("draft"),
    version: integer("version").notNull().default(1),
    featured: boolean("featured").notNull().default(false),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("guides_slug_unique").on(table.slug),
    index("guides_status_idx").on(table.status),
    index("guides_publication_idx").on(table.status, table.publishedAt, table.id),
    uniqueIndex("guides_featured_unique").on(table.featured).where(sql`${table.featured} = true`),
    check("guides_version_and_featured", sql`${table.version} > 0 and (not ${table.featured} or ${table.status} = 'published')`),
    check("guides_editorial_state", sql`${table.status} in ('draft', 'published')`),
  ],
);

export const guideProducts = pgTable(
  "guide_products",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    guideId: uuid("guide_id")
      .notNull()
      .references(() => guides.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(1),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("guide_products_guide_product_unique").on(
      table.guideId,
      table.productId,
    ),
    index("guide_products_guide_id_idx").on(table.guideId),
    uniqueIndex("guide_products_position_unique").on(table.guideId, table.position),
    index("guide_products_product_idx").on(table.productId),
    check("guide_products_position_positive", sql`${table.position} > 0`),
  ],
);

// ---------------------------------------------------------------------------
// Area de membros
// ---------------------------------------------------------------------------

export const favorites = pgTable(
  "favorites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    productId: uuid("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("favorites_user_product_unique").on(
      table.userId,
      table.productId,
    ),
    index("favorites_user_id_idx").on(table.userId),
    index("favorites_user_created_idx").on(table.userId, table.createdAt),
  ],
);

export const productSuggestions = pgTable(
  "product_suggestions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    authorId: text("author_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    description: text("description").notNull(),
    suggestedUrl: text("suggested_url"),
    status: suggestionStatusEnum("status").notNull().default("pending"),
    reviewerId: text("reviewer_id").references(() => user.id, {
      onDelete: "restrict",
    }),
    reviewNote: text("review_note"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("product_suggestions_author_id_idx").on(table.authorId),
    index("product_suggestions_status_idx").on(table.status),
    index("product_suggestions_author_created_idx").on(table.authorId, table.createdAt),
    index("product_suggestions_queue_idx").on(table.status, table.createdAt),
    check("product_suggestions_review_fields", sql`(${table.status} = 'pending' and ${table.reviewerId} is null and ${table.reviewedAt} is null and ${table.reviewNote} is null) or (${table.status} <> 'pending' and ${table.reviewerId} is not null and ${table.reviewedAt} is not null and ${table.reviewNote} is not null and btrim(${table.reviewNote}) <> '')`),
  ],
);

export const offerReports = pgTable(
  "offer_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    authorId: text("author_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    offerId: uuid("offer_id")
      .notNull()
      .references(() => offers.id, { onDelete: "cascade" }),
    reason: text("reason").notNull(),
    status: reportStatusEnum("status").notNull().default("open"),
    decision: text("decision"),
    reviewerId: text("reviewer_id").references(() => user.id, { onDelete: "restrict" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("offer_reports_offer_id_idx").on(table.offerId),
    index("offer_reports_status_idx").on(table.status),
    uniqueIndex("offer_reports_pending_unique").on(table.authorId, table.offerId).where(sql`${table.status} in ('open', 'reviewing')`),
    index("offer_reports_queue_idx").on(table.status, table.offerId, table.createdAt),
    check("offer_reports_review_fields", sql`(${table.status} in ('open', 'reviewing') and ${table.reviewerId} is null and ${table.reviewedAt} is null and ${table.decision} is null) or (${table.status} in ('resolved', 'dismissed') and ${table.reviewerId} is not null and ${table.reviewedAt} is not null and ${table.decision} is not null and btrim(${table.decision}) <> '')`),
  ],
);

// ---------------------------------------------------------------------------
// Moderacao e medicao
// ---------------------------------------------------------------------------

export const moderationEvents = pgTable(
  "moderation_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    authorId: text("author_id").references(() => user.id, {
      onDelete: "set null",
    }),
    entityType: varchar("entity_type", { length: 80 }).notNull(),
    entityId: varchar("entity_id", { length: 120 }).notNull(),
    action: varchar("action", { length: 80 }).notNull(),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("moderation_events_entity_idx").on(
      table.entityType,
      table.entityId,
      table.createdAt,
    ),
  ],
);

export const offerClickCounts = pgTable(
  "offer_click_counts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    offerId: uuid("offer_id")
      .notNull()
      .references(() => offers.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    total: bigint("total", { mode: "bigint" }).notNull().default(sql`0`),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("offer_click_counts_offer_day_unique").on(
      table.offerId,
      table.day,
    ),
    index("offer_click_counts_day_idx").on(table.day),
    check("offer_click_counts_nonnegative", sql`${table.total} >= 0`),
  ],
);
