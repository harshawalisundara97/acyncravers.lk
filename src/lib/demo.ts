/**
 * Demo copy of the site (Supabase, docs/testing/SUPABASE_DEMO_SETUP_REPORT.md). Everything here is off unless
 * DEMO_SITE=true, which Production never sets. Its job is to make a mix-up of databases impossible: a demo copy
 * starts only on the one database named in DEMO_DATABASE, and never sends messages or takes live payments.
 */
type Env = Record<string, string | undefined>;

export function isDemoSite(env: Env = process.env): boolean {
  return env.DEMO_SITE === "true";
}

const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

/**
 * Short name of a database a demo may use: the Supabase project ref, or `local:<port>/<database>` for one on this
 * computer. `null` for everything else, so the Production database (Neon) can never be one.
 */
export function demoDatabaseId(raw: string | undefined): string | null {
  let url: URL;
  try {
    url = new URL(raw ?? "");
  } catch {
    return null;
  }
  // `pg` lets ?host=, ?port=, ?user= and the like replace the parts checked below, so only these options are allowed.
  const allowed = ["sslmode", "sslrootcert", "uselibpqcompat", "pgbouncer"];
  if ([...url.searchParams.keys()].some((key) => !allowed.includes(key))) return null;
  const direct = /^db\.([a-z0-9]+)\.supabase\.co$/.exec(url.hostname);
  if (direct) return direct[1];
  // The shared pooler serves every project; the ref is in the user name: postgres.<ref>
  if (url.hostname.endsWith(".pooler.supabase.com")) return /\.([a-z0-9]+)$/.exec(decodeURIComponent(url.username))?.[1] ?? null;
  return LOCAL_HOSTS.includes(url.hostname) ? `local:${url.port || "5432"}${url.pathname}` : null;
}

/** Why this configuration may not run as a demo; empty = safe. Never includes a value that could be a secret. */
export function demoProblems(env: Env = process.env): string[] {
  const problems: string[] = [];
  const expected = env.DEMO_DATABASE?.trim();
  if (!expected) problems.push("DEMO_DATABASE is not set.");
  for (const name of ["DATABASE_URL", "DIRECT_URL"]) {
    if (name === "DIRECT_URL" && !env[name]) continue; // the running site doesn't need it
    const id = demoDatabaseId(env[name]);
    if (!id) problems.push(`${name} is not a Supabase or local database.`);
    else if (expected && id !== expected) problems.push(`${name} points to another database than DEMO_DATABASE.`);
  }
  if (env.VERCEL_ENV === "production") problems.push("A demo can't run as the Production deployment.");
  if (env.NOTIFICATIONS_MODE === "live") problems.push("NOTIFICATIONS_MODE must not be live.");
  if (env.PAYHERE_MODE === "live") problems.push("PAYHERE_MODE must not be live.");
  return problems;
}

/** Called before the first database connection. Does nothing outside a demo. */
export function assertDemoIsIsolated(env: Env = process.env): void {
  if (!isDemoSite(env)) return;
  const problems = demoProblems(env);
  if (problems.length > 0) throw new Error(`Demo site refused to start: ${problems.join(" ")}`);
}
