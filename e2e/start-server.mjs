// Playwright webServer: recreate the E2E database, migrate + seed it, then build the site and run it on the E2E port.
// A production build, not `next dev`: that one compiles pages and tidies its cache mid-test, which looks like a fault.
// Server output goes to e2e/.output/server.log, where the spec reads the test-mode SMS/email lines.
import { execSync, spawn } from "node:child_process";
import { createWriteStream, mkdirSync } from "node:fs";
import pg from "pg";
import { assertLocalServer } from "../src/lib/local-server.mjs";
import { E2E_PORT, SERVER_LOG, e2eDatabaseUrl, serverEnv } from "./e2e-env.mjs";

const dbUrl = new URL(e2eDatabaseUrl());
await assertLocalServer(dbUrl.toString());
const dbName = dbUrl.pathname.slice(1);
const admin = new URL(dbUrl);
admin.pathname = "/postgres";
admin.search = "";

const client = new pg.Client({ connectionString: admin.toString() });
await client.connect();
await client.query(`DROP DATABASE IF EXISTS "${dbName}" WITH (FORCE)`);
await client.query(`CREATE DATABASE "${dbName}"`);
await client.end();

const env = { ...process.env, ...serverEnv() };
execSync("npx prisma migrate deploy", { env, stdio: "inherit" });
execSync("npx prisma db seed", { env, stdio: "inherit" });
execSync("npx next build", { env, stdio: "inherit" });

mkdirSync("e2e/.output", { recursive: true });
const log = createWriteStream(SERVER_LOG);
const mock = new URL("./cloudinary-server-mock.mjs", import.meta.url).href;
const nextEnv = { ...env, NODE_OPTIONS: `${env.NODE_OPTIONS ?? ""} --import=${mock}`.trim() };
const server = spawn("npx", ["next", "start", "--port", String(E2E_PORT)], { env: nextEnv, stdio: ["ignore", "pipe", "pipe"] });
server.stdout.pipe(log);
server.stderr.pipe(log);
server.stderr.pipe(process.stderr);
server.on("exit", (code) => process.exit(code ?? 0));
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
