import { execSync } from "node:child_process";
import pg from "pg";
import { assertLocalServer } from "../../src/lib/local-server.mjs";
import { testDatabaseUrl } from "./test-database";

/** Recreates the test database with every migration applied, as `prisma migrate deploy` would in production. */
export default async function setup() {
  const url = testDatabaseUrl();
  await assertLocalServer(url);
  const admin = new URL(url);
  const name = admin.pathname.slice(1);
  admin.pathname = "/postgres";
  admin.search = "";
  const client = new pg.Client({ connectionString: admin.toString() });
  await client.connect();
  await client.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
  await client.query(`CREATE DATABASE "${name}"`);
  await client.end();
  execSync("npx prisma migrate deploy", { env: { ...process.env, DATABASE_URL: url }, stdio: "pipe" });
}
