// Runs the demo site against its own database (docs/testing/SUPABASE_DEMO_SETUP_REPORT.md).
//
//   npm run demo:setup-local   a Supabase database on this computer + .env.demo (needs Docker; refuses to replace .env.demo)
//   npm run demo:check         shows the target and whether it is safe to use; writes nothing
//   npm run demo:migrate       creates the tables and locks Supabase's web API out of them
//   npm run demo:seed          adds the made-up shops, people and orders, once
//   npm run demo:reset -- --yes   erases the demo database's rows and adds the demo data again
//   npm run demo:build / demo:start   builds and runs the site on NEXT_PUBLIC_SITE_URL
//   npm run demo:test          browser journey on the built demo; leaves test rows behind (then demo:reset)
//
// Every command reads .env.demo only and refuses to run unless it points at the database named in DEMO_DATABASE.
import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { parse } from "dotenv";
import pg from "pg";
import { demoProblems, isDemoSite } from "../../src/lib/demo";

const FILE = ".env.demo";
const LOCAL = { container: "acyncravers-demo-db", port: 55440, image: "public.ecr.aws/supabase/postgres:15.20.0.004" };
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
  const shell = Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("PG") && !k.startsWith("POSTGRES_")));
  return { ...shell, ...blank, NEXT_DIST_DIR: DIST, AUTH_TRUST_HOST: "true", ...demo, ...extra } as unknown as NodeJS.ProcessEnv;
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
  const secret = () => randomBytes(24).toString("base64url");
  const password = secret();
  execFileSync(
    "docker",
    ["run", "--detach", "--pull", "never", "--name", LOCAL.container, "--memory", "512m", "--publish", `127.0.0.1:${LOCAL.port}:5432`, "--env", "POSTGRES_PASSWORD", LOCAL.image],
    { env: { ...process.env, POSTGRES_PASSWORD: password }, stdio: ["ignore", "ignore", "inherit"] },
  );
  const url = `postgresql://postgres:${password}@127.0.0.1:${LOCAL.port}/postgres`;
  const values: Env = {
    DEMO_DATABASE: `local:${LOCAL.port}/postgres`,
    DATABASE_URL: `"${url}"`,
    DIRECT_URL: `"${url}"`,
    AUTH_SECRET: secret(),
    CRON_SECRET: secret(),
    DEMO_PASSWORD: secret(),
  };
  const text = readFileSync("scripts/demo/env.example", "utf8").replace(/^([A-Z_]+)=.*$/gm, (line, key: string) => (key in values ? `${key}=${values[key]}` : line));
  writeFileSync(FILE, text, { mode: 0o600, flag: "wx" });
  console.log(`Created ${FILE} and the database container "${LOCAL.container}". Wait a few seconds, then run "npm run demo:migrate".`);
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

async function reset(env: NodeJS.ProcessEnv): Promise<void> {
  if (!process.argv.includes("--yes")) throw new Error(`This erases every row in ${env.DEMO_DATABASE}. Add -- --yes to go on.`);
  await query(env, async (client) => {
    // Only a database this script filled: its admin is a made-up address no other site has.
    const { rowCount } = await client.query(`SELECT 1 FROM "User" WHERE email = 'admin@demo.acyncravers.invalid'`);
    const { rows } = await client.query<{ n: number }>(`SELECT count(*)::int AS n FROM "User"`);
    if (rowCount !== 1 && rows[0].n > 0) throw new Error("This database has users but no demo admin. Not erasing it.");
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
