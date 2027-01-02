// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { assertLocalServer, assertServerIsHere } from "./local-server.mjs";

/** A made-up connection: what this computer sees of it, and what the server says it sees. */
function connection(server: Record<string, unknown> = {}, socket: Record<string, unknown> = {}) {
  const seen = { client: "127.0.0.1", client_port: 50001, server: "127.0.0.1", server_port: 5432, ...server };
  return {
    connection: { stream: { localAddress: "127.0.0.1", localPort: 50001, remoteAddress: "127.0.0.1", remotePort: 5432, ...socket } },
    query: vi.fn(async () => ({ rows: [seen] })),
    end: vi.fn(async () => {}),
  };
}
const V6 = { client: "::1", server: "::1" };
const V6_SOCKET = { localAddress: "::1", remoteAddress: "::1" };
const mac = { env: {} as NodeJS.ProcessEnv, platform: "darwin" as const };

describe("assertServerIsHere", () => {
  it("accepts a server on this computer, over IPv4 and IPv6", async () => {
    await expect(assertServerIsHere(connection(), mac)).resolves.toBeUndefined();
    await expect(assertServerIsHere(connection(V6, V6_SOCKET), mac)).resolves.toBeUndefined();
    await expect(assertServerIsHere(connection({}, { localAddress: "::ffff:127.0.0.1", remoteAddress: "::ffff:127.0.0.1" }), mac)).resolves.toBeUndefined();
  });

  it("refuses a hosted database behind a tunnel", async () => {
    for (const [what, server] of Object.entries({
      "hosted server": { client: "10.0.0.7", client_port: 41000, server: "10.0.0.9" },
      "server on the machine the tunnel ends at": { client_port: 41000 },
      "same port by chance, other address": { server: "10.0.0.9" },
      "other server port": { server_port: 6432 },
      "connected through a socket file there": { client: null, client_port: null, server: null, server_port: null },
    })) {
      await expect(assertServerIsHere(connection(server), mac), what).rejects.toThrow(/not on this computer/);
    }
    await expect(assertServerIsHere({ query: async () => ({ rows: [] }) }, mac)).rejects.toThrow(/not on this computer/);
  });

  it("allows a private container network in GitHub's checks only", async () => {
    const service = { client: "172.18.0.1", client_port: 41000, server: "172.18.0.2" };
    const github = { GITHUB_ACTIONS: "true" } as unknown as NodeJS.ProcessEnv;
    await expect(assertServerIsHere(connection(service), { env: github, platform: "linux" })).resolves.toBeUndefined();
    await expect(assertServerIsHere(connection(service), { env: github, platform: "darwin" })).rejects.toThrow(/Refusing/);
    await expect(assertServerIsHere(connection(service), { env: mac.env, platform: "linux" })).rejects.toThrow(/Refusing/);
    await expect(assertServerIsHere(connection({ ...service, server: "52.1.2.3" }), { env: github, platform: "linux" })).rejects.toThrow(/Refusing/);
  });
});

describe("assertLocalServer", () => {
  const ADDRESS = "postgresql://u:s3cret@localhost:5432/acyncravers?schema=public";
  const resolveLocalhost = async () => ["127.0.0.1", "::1"];
  const refused = () => Promise.reject(Object.assign(new Error("s3cret"), { code: "ECONNREFUSED" }));

  it("asks both addresses of localhost, and only the server's own database", async () => {
    const open = vi.fn(async (url: string) => (url.includes("[::1]") ? connection(V6, V6_SOCKET) : connection()));
    await assertLocalServer(ADDRESS, { open, resolveLocalhost });
    expect(open.mock.calls.map(([url]) => url)).toEqual(["postgresql://u:s3cret@127.0.0.1:5432/postgres", "postgresql://u:s3cret@[::1]:5432/postgres"]);
  });

  it("refuses when either address leads to a tunnel", async () => {
    for (const tunnelled of ["127.0.0.1", "[::1]"]) {
      const open = async (url: string) => {
        const v6 = url.includes("[::1]");
        return connection({ ...(v6 ? V6 : {}), ...(url.includes(tunnelled) ? { client_port: 41000 } : {}) }, v6 ? V6_SOCKET : {});
      };
      await expect(assertLocalServer(ADDRESS, { open, resolveLocalhost }), tunnelled).rejects.toThrow(/not on this computer/);
    }
  });

  it("needs one server to answer, and passes over an address nothing listens on", async () => {
    await expect(assertLocalServer(ADDRESS, { open: (url) => (url.includes("[::1]") ? refused() : Promise.resolve(connection())), resolveLocalhost })).resolves.toBeUndefined();
    await expect(assertLocalServer(ADDRESS, { open: refused, resolveLocalhost })).rejects.toThrow(/no database server answers/);
  });

  it("refuses when it can't check, without printing the address", async () => {
    const open = () => Promise.reject(Object.assign(new Error("password s3cret"), { code: "28P01" }));
    await expect(assertLocalServer(ADDRESS, { open, resolveLocalhost })).rejects.toThrow(/^(?!.*s3cret).*28P01/);
  });

  it("refuses when this computer's settings send localhost elsewhere", async () => {
    await expect(assertLocalServer(ADDRESS, { open: async () => connection(), resolveLocalhost: async () => ["192.0.2.10"] })).rejects.toThrow(/Refusing/);
  });

  it("closes the connection after a refusal too", async () => {
    const client = connection({ client_port: 41000 });
    await expect(assertLocalServer(ADDRESS.replace("localhost", "127.0.0.1"), { open: async () => client })).rejects.toThrow();
    expect(client.end).toHaveBeenCalledOnce();
  });
});
