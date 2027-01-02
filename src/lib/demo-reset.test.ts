// @vitest-environment node
import { tmpdir } from "node:os";
import { describe, expect, it } from "vitest";
import { assertDemoErasable, assertOwnDemoServer, localDemoProblems } from "./demo-reset";

const LOCAL = "local:55440/postgres";
const REF = "abcdefghijklmnopqrst";
const ADMIN = "admin@demo.acyncravers.invalid";
const url = (host: string) => `postgresql://postgres:pw@${host}:55440/postgres`;

/** A made-up database: whether it has a User table, and who its admins are. Records what it was asked. */
function database(hasTable: boolean, admins: string[]) {
  const asked: string[] = [];
  return { asked, query: async (sql: string) => (asked.push(sql), { rows: sql.includes("to_regclass") ? [{ ok: hasTable }] : admins.map((email) => ({ email })) }) };
}

describe("localDemoProblems", () => {
  const env = (host: string, id = LOCAL) => ({ DEMO_DATABASE: id, DATABASE_URL: url(host), DIRECT_URL: url(host) });

  it("accepts the one local demo server, written as 127.0.0.1 only", () => {
    expect(localDemoProblems(env("127.0.0.1"), LOCAL)).toEqual([]);
    for (const host of ["localhost", "[::1]"]) expect(localDemoProblems(env(host), LOCAL), host).toHaveLength(2);
    expect(localDemoProblems(env("127.0.0.1", "local:5432/acyncravers"), LOCAL)).toHaveLength(1);
  });

  it("leaves a hosted demo to its own checks", () => {
    expect(localDemoProblems({ DEMO_DATABASE: REF, DATABASE_URL: `postgresql://postgres:pw@db.${REF}.supabase.co/postgres` }, LOCAL)).toEqual([]);
  });
});

describe("assertDemoErasable", () => {
  it("accepts a database whose only admin is the demo's", async () => {
    await expect(assertDemoErasable(database(true, [ADMIN]), { id: LOCAL, adminEmail: ADMIN })).resolves.toBeUndefined();
  });

  it("refuses an empty database, hosted or local, with or without the table", async () => {
    for (const id of [LOCAL, REF]) {
      await expect(assertDemoErasable(database(true, []), { id, confirm: id, adminEmail: ADMIN }), id).rejects.toThrow(/Refusing to erase/);
      await expect(assertDemoErasable(database(false, []), { id, confirm: id, adminEmail: ADMIN }), id).rejects.toThrow(/no demo tables/);
    }
  });

  it("refuses a database with another admin", async () => {
    for (const admins of [["owner@example.com"], [ADMIN, "owner@example.com"]]) {
      await expect(assertDemoErasable(database(true, admins), { id: LOCAL, adminEmail: ADMIN })).rejects.toThrow(/Refusing to erase/);
    }
  });

  it("asks nothing of a hosted database that was not named again", async () => {
    for (const confirm of [undefined, "", "otherref", LOCAL]) {
      const db = database(true, [ADMIN]);
      await expect(assertDemoErasable(db, { id: REF, confirm, adminEmail: ADMIN })).rejects.toThrow(/--confirm-db/);
      expect(db.asked).toEqual([]);
    }
    await expect(assertDemoErasable(database(true, [ADMIN]), { id: REF, confirm: REF, adminEmail: ADMIN })).resolves.toBeUndefined();
  });
});

describe("assertOwnDemoServer", () => {
  const server = (folder: string, clientPort = 50001) => ({
    connection: { stream: { localAddress: "127.0.0.1", localPort: 50001, remoteAddress: "127.0.0.1", remotePort: 55440 } },
    query: async (sql: string) => ({ rows: sql.includes("data_directory") ? [{ folder }] : [{ client: "127.0.0.1", client_port: clientPort, server: "127.0.0.1", server_port: 55440 }] }),
  });

  it("accepts only the server that keeps its data in the demo folder", async () => {
    await expect(assertOwnDemoServer(server(tmpdir()), tmpdir())).resolves.toBeUndefined();
    await expect(assertOwnDemoServer(server("/"), tmpdir())).rejects.toThrow(/demo folder/);
    await expect(assertOwnDemoServer(server("/var/lib/postgresql/data"), tmpdir())).rejects.toThrow(/demo folder/);
  });

  it("refuses a tunnel even when it names the same folder", async () => {
    await expect(assertOwnDemoServer(server(tmpdir(), 41000), tmpdir())).rejects.toThrow(/not on this computer/);
  });
});
