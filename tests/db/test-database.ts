import "dotenv/config";
import { erasableDatabaseUrl } from "../../src/lib/local-database.mjs";

/** TEST_DATABASE_URL, or DATABASE_URL with the database renamed. The tests wipe it: see the checks in local-database.mjs. */
export function testDatabaseUrl(): string {
  const own = process.env.TEST_DATABASE_URL;
  if (own) return erasableDatabaseUrl(own, "test");
  const url = new URL(erasableDatabaseUrl(process.env.DATABASE_URL, "development"));
  url.pathname = "/acyncravers_test";
  return erasableDatabaseUrl(url.toString(), "test");
}
