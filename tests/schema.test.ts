import { getTableName } from "drizzle-orm";
import { describe, expect, it } from "vitest";

import * as schema from "../src/db/schema";

const expectedTables = [
  "user",
  "session",
  "account",
  "verification",
  "categories",
  "products",
  "product_variants",
  "stores",
  "offers",
  "price_observations",
  "guides",
  "guide_products",
  "favorites",
  "product_suggestions",
  "offer_reports",
  "moderation_events",
  "offer_click_counts",
  "ia_guard",
  "import_jobs",
  "price_alerts",
  "ml_credenciais",
];

describe("schema do banco", () => {
  it("declara todas as tabelas do modelo de dados", () => {
    const tableNames = Object.values(schema)
      .map((value) => {
        try {
          const name = getTableName(value as never);
          return typeof name === "string" ? name : "";
        } catch {
          return "";
        }
      })
      .filter((name) => name.length > 0);

    for (const table of expectedTables) {
      expect(tableNames).toContain(table);
    }
  });
});
