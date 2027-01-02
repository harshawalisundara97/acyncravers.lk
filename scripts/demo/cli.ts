// Runs the demo site against its own database (docs/testing/SUPABASE_DEMO_SETUP_REPORT.md).
//
//   npm run demo:setup-local   a native PostgreSQL database in this project + .env.demo (no Docker; refuses to replace .env.demo)
//   npm run demo:db-up         start that database if it is stopped
//   npm run demo:db-down       stop that database when you are done
//   npm run demo:check         shows the target and whether it is safe to use; writes nothing
//   npm run demo:migrate       creates the tables and locks Supabase's web API out of them
//   npm run demo:seed          adds the made-up shops, people and orders, once
//   npm run demo:reset -- --yes   erases the demo database's rows and adds the demo data again
//                              (a hosted one also needs --confirm-db <project ref>)
//   npm run demo:build / demo:start   builds and runs the site on NEXT_PUBLIC_SITE_URL
//   npm run demo:test          browser journey on the built demo; leaves test rows behind (then demo:reset)
//
// Every command reads .env.demo only and refuses to run unless it points at the database named in DEMO_DATABASE.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parse } from "dotenv";
import pg from "pg";
import { demoProblems, isDemoSite } from "../../src/lib/demo";
import { assertDemoErasable, assertOwnDemoServer, isLocalDemo, localDemoProblems } from "../../src/lib/demo-reset";
import { ADMIN_EMAIL } from "./data";

const FILE = ".env.demo";
const LOCAL = { port: 55440, dataDir: ".pgdata-demo" };
const LOCAL_ID = `local:${LOCAL.port}/postgres`;

/** Full path to a PostgreSQL 15 program (initdb, pg_ctl, psql, pg_isready). */
function pgBin(name: string): string {
  const dirs = [process.env.DEMO_PG_BINDIR, "/opt/homebrew/opt/postgresql@15/bin", "/usr/local/opt/postgresql@15/bin"].filter((d): d is string => Boolean(d));
  for (const dir of dirs) {
    const file = join(dir, name);
    if (existsSync(file)) return file;
  }
  throw new Error(`Can't find PostgreSQL 15's "${name}". Install it (brew install postgresql@15) or set DEMO_PG_BINDIR to its bin folder.`);
}

const dataDir = (): string => join(process.cwd(), LOCAL.dataDir);

/** The shell's settings without PostgreSQL's own, which could send a command to another server. */
const shellEnv = (): NodeJS.ProcessEnv => Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("PG") && !k.startsWith("POSTGRES_"))) as NodeJS.ProcessEnv;

/** For PostgreSQL's own programs. On macOS they refuse to start in a shell without a language setting, as some editors open. */
const pgEnv = (): NodeJS.ProcessEnv => ({ ...shellEnv(), LC_ALL: "en_US.UTF-8" });

/** True when any PostgreSQL server answers on the demo port, this project's or not. */
const portAnswers = (): boolean => spawnSync(pgBin("pg_isready"), ["-h", "127.0.0.1", "-p", String(LOCAL.port)], { stdio: "ignore", env: pgEnv() }).status === 0;

/** True when the server in this project's own folder is running. */
const dbRunning = (): boolean => existsSync(join(dataDir(), "PG_VERSION")) && spawnSync(pgBin("pg_ctl"), ["-D", dataDir(), "status"], { stdio: "ignore", env: pgEnv() }).status === 0 && portAnswers();

function refuseOtherServer(): void {
  if (portAnswers()) throw new Error(`Another database server is using port ${LOCAL.port}. It is not this project's demo database; stop it first.`);
}

/** Launch the isolated cluster, bound to localhost on the demo port, with its socket inside the data folder. */
function startServer(): void {
  const dir = dataDir();
  run(pgBin("pg_ctl"), ["-D", dir, "-l", join(dir, "server.log"), "-w", "-o", `-p ${LOCAL.port} -c listen_addresses=127.0.0.1 -c unix_socket_directories=${dir}`, "start"], pgEnv());
}

/** Start the project-local demo database if it is not already up. */
function dbUp(): void {
  if (!existsSync(join(dataDir(), "PG_VERSION"))) throw new Error(`No demo database at ${LOCAL.dataDir}. Run "npm run demo:setup-local" first.`);
  if (dbRunning()) return console.log(`Demo database already running on 127.0.0.1:${LOCAL.port}.`);
  refuseOtherServer();
  startServer();
  console.log(`Demo database up on 127.0.0.1:${LOCAL.port}. Stop it with "npm run demo:db-down".`);
}

/** Stop the project-local demo database if it is running. */
function dbDown(): void {
  if (!dbRunning()) return console.log("Demo database is not running.");
  run(pgBin("pg_ctl"), ["-D", dataDir(), "stop", "-m", "fast", "-s"], pgEnv());
  console.log("Demo database stopped.");
}
const DIST = ".next-demo";
const TEST_PORT = "3201";

type Env = Record<string, string>;
const readEnv = (file: string): Env => (existsSync(file) ? parse(readFileSync(file)) : {});

/**
 * Environment for a demo command. Next.js and Prisma also read .env, so every setting known to this project is set
 * here, empty when .env.demo doesn't have it: nothing can fall through from another environment.
 */
function demoEnv(extra: Env = {}): NodeJS.ProcessEnv {
  const demo = readEnv(FILE);
  const known = [".env.example", ".env", ".env.local", ".env.development", ".env.production"].flatMap((f) => Object.keys(readEnv(f)));
  const optional = [...readFileSync(".env.example", "utf8").matchAll(/^#?\s*([A-Z][A-Z0-9_]+)=/gm)].map((m) => m[1]);
  const blank = Object.fromEntries([...known, ...optional, "VERCEL_ENV", "DIRECT_URL", "DEMO_DATABASE", "DEMO_SITE"].map((k) => [k, ""]));
  return { ...shellEnv(), ...blank, NEXT_DIST_DIR: DIST, AUTH_TRUST_HOST: "true", ...demo, ...extra } as unknown as NodeJS.ProcessEnv;
}

function checked(extra: Env = {}): NodeJS.ProcessEnv {
  if (!existsSync(FILE)) throw new Error(`${FILE} doesn't exist. Run "npm run demo:setup-local", or copy scripts/demo/env.example.`);
  const env = demoEnv(extra);
  const problems = demoProblems(env);
  if (!isDemoSite(env)) problems.push("DEMO_SITE must be true.");
  if (!env.DIRECT_URL) problems.push("DIRECT_URL is not set.");
  for (const name of ["AUTH_SECRET", "CRON_SECRET", "DEMO_PASSWORD"]) {
    const value = env[name] ?? "";
    if (value.length < 12) problems.push(`${name} is missing or shorter than 12 characters.`);
    else if (Object.values({ ...readEnv(".env"), ...readEnv(".env.local") }).includes(value)) problems.push(`${name} is also used in another environment.`);
  }
  // On this computer only the server in this project's folder counts, never another one that uses its port.
  if (isLocalDemo(env)) {
    problems.push(...localDemoProblems(env, LOCAL_ID));
    if (!dbRunning()) problems.push('The demo database is not running. Start it with "npm run demo:db-up".');
  }
  if (problems.length > 0) throw new Error(`Refusing to run:\n- ${problems.join("\n- ")}`);
  console.log(`Demo database: ${env.DEMO_DATABASE}`);
  return env;
}

function run(command: string, args: string[], env: NodeJS.ProcessEnv): void {
  const { status } = spawnSync(command, args, { env, stdio: "inherit" });
  if (status !== 0) throw new Error(`${command} ${args[0] ?? ""} ${args[1] ?? ""} failed (exit ${status ?? "signal"}).`);
}

async function query<T>(env: NodeJS.ProcessEnv, work: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: env.DIRECT_URL });
  await client.connect();
  try {
    if (isLocalDemo(env)) await assertOwnDemoServer(client, dataDir());
    return await work(client);
  } finally {
    await client.end();
  }
}

/** Tables Supabase's web API roles could still read or write, or without RLS. Must be empty. */
async function openTables(client: pg.Client): Promise<string[]> {
  const { rows } = await client.query<{ name: string }>(`
    SELECT c.relname AS name FROM pg_class c
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')
      AND (NOT c.relrowsecurity OR EXISTS (
        SELECT 1 FROM pg_roles r WHERE r.rolname IN ('anon', 'authenticated', 'service_role')
          AND has_table_privilege(r.oid, c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')))
    ORDER BY 1`);
  return rows.map((r) => r.name);
}

function setupLocal(): void {
  if (existsSync(FILE)) throw new Error(`${FILE} already exists; not replacing it.`);
  const dir = dataDir();
  if (existsSync(dir)) throw new Error(`${LOCAL.dataDir} already exists. Delete that folder to start over, or run "npm run demo:db-up".`);
  refuseOtherServer();
  const secret = () => randomBytes(24).toString("base64url");
  const password = secret();

  // Initialise an isolated PostgreSQL 15 cluster inside the project (never the shared server on 5432).
  const pwFile = join(tmpdir(), `demo-pw-${randomBytes(8).toString("hex")}`);
  writeFileSync(pwFile, password, { mode: 0o600 });
  try {
    run(pgBin("initdb"), ["-D", dir, "-U", "postgres", "--auth=scram-sha-256", `--pwfile=${pwFile}`, "--encoding=UTF8"], pgEnv());
    startServer();

    // Recreate Supabase's web-API roles so demo:migrate's lock-down check stays meaningful (plain Postgres has none).
    run(pgBin("psql"), ["-X", "-v", "ON_ERROR_STOP=1", "-h", "127.0.0.1", "-p", String(LOCAL.port), "-U", "postgres", "-d", "postgres", "-f", "scripts/demo/roles.sql"], { ...pgEnv(), PGPASSWORD: password });

    const url = `postgresql://postgres:${password}@127.0.0.1:${LOCAL.port}/postgres`;
    const values: Env = {
      DEMO_DATABASE: LOCAL_ID,
      DATABASE_URL: `"${url}"`,
      DIRECT_URL: `"${url}"`,
      AUTH_SECRET: secret(),
      CRON_SECRET: secret(),
      DEMO_PASSWORD: secret(),
    };
    const text = readFileSync("scripts/demo/env.example", "utf8").replace(/^([A-Z_]+)=.*$/gm, (line, key: string) => (key in values ? `${key}=${values[key]}` : line));
    writeFileSync(FILE, text, { mode: 0o600, flag: "wx" });
  } catch (error) {
    // The password would be lost, so a half-made database is useless. This run created the folder, so it can go.
    if (dbRunning()) dbDown();
    rmSync(dir, { recursive: true, force: true });
    throw error;
  } finally {
    rmSync(pwFile, { force: true });
  }
  console.log(`Created ${FILE} and a native demo database in ${LOCAL.dataDir}, running on 127.0.0.1:${LOCAL.port}. Run "npm run demo:migrate" next; stop the database later with "npm run demo:db-down".`);
}

async function migrate(env: NodeJS.ProcessEnv): Promise<void> {
  // Prisma refuses a database that already holds other tables, so this can't land on another project's data.
  run("npx", ["prisma", "migrate", "deploy"], { ...env, DATABASE_URL: env.DIRECT_URL });
  await query(env, async (client) => {
    await client.query(readFileSync("scripts/demo/lock-down.sql", "utf8"));
    const open = await openTables(client);
    if (open.length > 0) throw new Error(`Supabase's web API could still reach: ${open.join(", ")}`);
  });
  console.log("Tables are ready, and closed to Supabase's web API.");
}

const seed = (env: NodeJS.ProcessEnv) =>
  // `react-server` lets the seed use the app's own server code, so its orders follow the real rules.
  run("npx", ["tsx", "--conditions=react-server", "scripts/demo/seed.ts"], { ...env, DATABASE_URL: env.DIRECT_URL });

/** The value after --confirm-db: a hosted demo database has to be named again before it is erased. */
function confirmed(): string | undefined {
  const at = process.argv.indexOf("--confirm-db");
  return at === -1 ? undefined : process.argv[at + 1];
}

async function reset(env: NodeJS.ProcessEnv): Promise<void> {
  if (!process.argv.includes("--yes")) throw new Error(`This erases every row in ${env.DEMO_DATABASE}. Add -- --yes to go on.`);
  await query(env, async (client) => {
    await assertDemoErasable(client, { id: env.DEMO_DATABASE ?? "", confirm: confirmed(), adminEmail: ADMIN_EMAIL });
    const { rows: tables } = await client.query<{ t: string }>(`SELECT quote_ident(tablename) AS t FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`);
    await client.query(`TRUNCATE ${tables.map((r) => `public.${r.t}`).join(", ")}`);
  });
  seed(env);
}

async function check(env: NodeJS.ProcessEnv): Promise<void> {
  await query(env, async (client) => {
    const { rows } = await client.query<{ version: string; tables: number }>(
      `SELECT current_setting('server_version') AS version, (SELECT count(*)::int FROM pg_tables WHERE schemaname = 'public') AS tables`,
    );
    console.log(`PostgreSQL ${rows[0].version}, ${rows[0].tables} tables.`);
    const open = await openTables(client);
    console.log(open.length === 0 ? "No table is open to Supabase's web API." : `OPEN to Supabase's web API: ${open.join(", ")}. Run "npm run demo:migrate".`);
    if (open.length > 0) process.exitCode = 1;
  });
  // The running site uses the other address: prove that one works too.
  const client = new pg.Client({ connectionString: env.DATABASE_URL });
  await client.connect();
  await client.end();
  console.log("Both addresses connect.");
}

async function main() {
  const command = process.argv[2];
  if (command === "setup-local") return setupLocal();
  if (command === "db-up") return dbUp();
  if (command === "db-down") return dbDown();
  const env = checked();
  switch (command) {
    case "check":
      return check(env);
    case "migrate":
      return migrate(env);
    case "seed":
      return seed(env);
    case "reset":
      return reset(env);
    case "build":
      return run("npx", ["next", "build"], env);
    case "start":
      return run("npx", ["next", "start", "--port", new URL(env.NEXT_PUBLIC_SITE_URL || "http://localhost:3200").port || "3200"], env);
    case "test":
      // Uploads go to a stand-in for Cloudinary, as in the project's other browser test.
      return run("npx", ["playwright", "test", "--config", "playwright.demo.config.ts"], {
        ...checked({
          NEXT_PUBLIC_SITE_URL: `http://localhost:${TEST_PORT}`,
          CLOUDINARY_CLOUD_NAME: "e2e-cloud",
          CLOUDINARY_API_KEY: "e2e-key",
          CLOUDINARY_API_SECRET: "e2e-secret-not-real",
        }),
      });
    default:
      throw new Error(`Unknown command "${command ?? ""}". See the top of scripts/demo/cli.ts.`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
