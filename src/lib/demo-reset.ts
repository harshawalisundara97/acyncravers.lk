import { realpathSync } from "node:fs";
import { demoDatabaseId } from "./demo";
import { assertServerIsHere } from "./local-server.mjs";

/** Checks of `npm run demo:*` (scripts/demo/cli.ts) beyond the address check every demo copy makes (demo.ts). */
type Client = Parameters<typeof assertServerIsHere>[0];
type Env = Record<string, string | undefined>;

export const isLocalDemo = (env: Env): boolean => env.DEMO_DATABASE?.trim().startsWith("local:") ?? false;

/** A demo on this computer is one server on 127.0.0.1. `localhost` and [::1] could reach another program on that port. */
export function localDemoProblems(env: Env, localId: string): string[] {
  if (!isLocalDemo(env)) return [];
  const problems = env.DEMO_DATABASE?.trim() === localId ? [] : [`A demo database on this computer must be ${localId}.`];
  for (const name of ["DATABASE_URL", "DIRECT_URL"]) {
    if (env[name] && demoDatabaseId(env[name]) && new URL(env[name]).hostname !== "127.0.0.1") problems.push(`${name} must use 127.0.0.1.`);
  }
  return problems;
}

/** Throws unless this connection reached the server that keeps its data in this project's folder. */
export async function assertOwnDemoServer(client: Client, folder: string): Promise<void> {
  await assertServerIsHere(client);
  const { rows } = await client.query("SELECT current_setting('data_directory') AS folder");
  let same = false;
  try {
    same = realpathSync(rows[0].folder) === realpathSync(folder);
  } catch {
    // A folder that isn't on this computer: not ours.
  }
  if (!same) throw new Error("Refusing to run: this server does not keep its data in this project's demo folder.");
}

/**
 * Throws unless the demo's own admin is in this database: only the demo data script makes that account. An empty
 * database is not a demo. A hosted one must also be named again with --confirm-db.
 */
export async function assertDemoErasable(client: Client, { id, confirm, adminEmail }: { id: string; confirm?: string; adminEmail: string }): Promise<void> {
  if (!id.startsWith("local:") && confirm !== id) throw new Error(`Refusing to erase the hosted database ${id}. Add --confirm-db ${id} if that is the demo.`);
  const { rows: found } = await client.query(`SELECT to_regclass('public."User"') IS NOT NULL AS ok`);
  if (!found[0]?.ok) throw new Error("Refusing to erase: this database has no demo tables.");
  const { rows } = await client.query(`SELECT email FROM "User" WHERE role = 'ADMIN'`);
  if (rows.length !== 1 || rows[0].email !== adminEmail) {
    throw new Error("Refusing to erase: the demo admin is not this database's only admin. For an empty demo database use `npm run demo:seed`.");
  }
}
