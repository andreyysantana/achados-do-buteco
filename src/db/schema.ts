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
    check("products_version_positive", sql`${table.version} > 0`),
    check("products_editorial_state", sql`${table.status} in ('draft', 'published')`),
    check("products_image_license", sql`${table.imageUrl} is null or (${table.imageLicense} is not null and btrim(${table.imageLicense}) <> '')`),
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
    check("offers_version_positive", sql`${table.version} > 0`),
    check("offers_seller_nonempty", sql`${table.seller} <> ''`),
    check("offers_listing_reference", sql`${table.listingId} is not null and btrim(${table.listingId}) <> ''`),
    check("offers_lifecycle_dates", sql`(${table.status} = 'ended') = (${table.endedAt} is not null) and (${table.status} = 'draft') = (${table.publishedAt} is null)`),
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
    check("price_observations_amounts", sql`${table.amountCents} > 0 and ${table.shippingCents} >= 0`),
  ],
);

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
