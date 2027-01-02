// Every command that can erase a development or test database asks here first: Prisma's (prisma.config.ts and
// scripts/prisma-dev.mjs), the database tests and the browser test. Plain JavaScript, because Node runs some of them directly.
// These are checks of the address; local-server.mjs then asks the server itself. The demo adds its own (demo.ts, demo-reset.ts).
// What this cannot stop is listed in docs/testing/DOCKER_FREE_MIGRATION_REPORT.md, section 5.
import { resolve } from "node:path";

/** The only spellings of "this computer" accepted anywhere, the demo included. Others, such as [::ffff:127.0.0.1] or 127.1, are refused. */
export const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];
// `pg` lets ?host=, ?port= and the like replace the parts checked below, so only these options are allowed.
const OPTIONS = ["schema", "sslmode", "connection_limit"];
const NAMES = {
  development: { pattern: /^acyncravers(_[a-z0-9]+)*$/, rule: "start with acyncravers" },
  test: { pattern: /^acyncravers(_[a-z0-9]+)*_test$/, rule: "start with acyncravers and end with _test" },
  e2e: { pattern: /^acyncravers(_[a-z0-9]+)*_e2e$/, rule: "start with acyncravers and end with _e2e" },
};

/**
 * The address, if it is this project's own database on this computer. Throws otherwise, without printing the address.
 * @param {string | undefined} raw
 * @param {"development" | "test" | "e2e"} use
 * @returns {string}
 */
export function erasableDatabaseUrl(raw, use) {
  if (!raw) throw new Error("Refusing to run: no database address is set (see .env.example).");
  /** @type {URL} */
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Refusing to run: the database address is not valid.");
  }
  if (!["postgresql:", "postgres:"].includes(url.protocol)) throw new Error("Refusing to run: not a PostgreSQL address.");
  if (!LOCAL_HOSTS.includes(url.hostname)) throw new Error(`Refusing to run: the database is on ${url.hostname || "an unnamed host"}, not on this computer.`);
  const option = [...url.searchParams.keys()].find((key) => !OPTIONS.includes(key));
  if (option) throw new Error(`Refusing to run: the database address has the option "${option}", which is not allowed here.`);
  const name = url.pathname.slice(1);
  if (!NAMES[use].pattern.test(name)) throw new Error(`Refusing to use the database "${name}": its name must ${NAMES[use].rule}, because this command can erase it.`);
  // `pg` would take a missing port from PGPORT and Prisma would not: say it, so that both mean the same server.
  if (!url.port) url.port = "5432";
  return url.toString();
}

// Prisma commands that erase nothing, or that a release needs on a hosted database. Every other one is checked.
const HARMLESS = ["", "generate", "validate", "format", "version", "debug", "studio", "migrate deploy", "migrate status", "migrate resolve", "migrate diff", "db seed", "db pull"];
const ERASING = ["reset", "dev", "push", "execute", "drop"];
const WITH_VALUE = ["--schema", "--config", "--url", "--name", "-n", "--file"];

/**
 * Splits what was typed after `prisma` into command words and options, wherever the options stand.
 * @param {string[]} args
 */
function readPrismaArguments(args) {
  /** @type {string[]} */
  const words = [];
  /** @type {{ name: string, value: string | undefined }[]} */
  const options = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (!arg.startsWith("-")) words.push(arg);
    else if (arg.includes("=")) options.push({ name: arg.slice(0, arg.indexOf("=")), value: arg.slice(arg.indexOf("=") + 1) });
    else options.push({ name: arg, value: WITH_VALUE.includes(arg) ? args[++i] : undefined });
  }
  return { words, options };
}

/**
 * The database a Prisma command could erase, already checked, or null for a harmless command. Throws on any other
 * database, whether it comes from the settings or from --url, and on another settings file.
 * @param {string[]} argv all of process.argv
 * @param {string | undefined} raw DATABASE_URL
 * @param {string} configFile full path of this project's prisma.config.ts
 * @returns {string[] | null} every address to check, without repeats
 */
export function prismaTargets(argv, raw, configFile) {
  const args = argv.slice(2);
  const { words, options } = readPrismaArguments(args);
  const command = words.slice(0, ["migrate", "db"].includes(words[0]) ? 2 : 1).join(" ");
  if (HARMLESS.includes(command) && !args.some((arg) => ERASING.includes(arg))) return null;
  for (const { name, value } of options) {
    if (name === "--config" && (!value || resolve(value) !== configFile)) throw new Error("Refusing to run: only this project's prisma.config.ts may be used with a command that can erase a database.");
  }
  const addresses = [raw, ...options.filter(({ name }) => name === "--url").map(({ value }) => value)];
  return [...new Set(addresses.map((address) => erasableDatabaseUrl(address, "development")))];
}

/**
 * For the npm commands: no other database and no other settings file can be named on the command line.
 * @param {string[]} args
 */
export function refuseOverrides(args) {
  const found = args.find((arg) => /^--?(url|config)(=|$)/i.test(arg));
  if (found) throw new Error(`Refusing to run: ${found.split("=")[0]} is not allowed here. The database comes from DATABASE_URL in .env.`);
}
