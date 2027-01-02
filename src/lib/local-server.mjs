// Asks a database server whether it runs on this computer. An address can't tell: a tunnel makes a hosted database
// answer on localhost. But a server here sees the very port this connection left from; behind a tunnel it sees the tunnel's.
import { lookup } from "node:dns/promises";
import pg from "pg";

/** @param {string | null | undefined} address */
const plain = (address) => (address ?? "").replace(/^::ffff:/i, "");
/** @param {string} address */
const isLoopback = (address) => address === "127.0.0.1" || address === "::1";

/**
 * GitHub's checks run PostgreSQL beside the job in a private network, so its two ends differ. Linux only: it can't apply on a Mac.
 * @param {string} address
 */
const isGithubService = (address, env = process.env, platform = process.platform) => env.GITHUB_ACTIONS === "true" && platform === "linux" && /^172\.(1[6-9]|2\d|3[01])\./.test(address);

/**
 * Throws unless the server at the other end of this connection runs on this computer. Reads only.
 * @param {{ query: (sql: string) => Promise<{ rows: any[] }>, connection?: any }} client connected `pg` client
 * @param {{ env?: NodeJS.ProcessEnv, platform?: NodeJS.Platform }} [where] for tests
 */
export async function assertServerIsHere(client, where = {}) {
  const socket = client.connection?.stream;
  const { rows } = await client.query(
    "SELECT host(inet_client_addr()) AS client, inet_client_port() AS client_port, host(inet_server_addr()) AS server, inet_server_port() AS server_port",
  );
  const seen = rows[0] ?? {};
  const same =
    Boolean(socket?.localPort) &&
    isLoopback(plain(seen.client)) &&
    isLoopback(plain(seen.server)) &&
    plain(seen.client) === plain(socket.localAddress) &&
    plain(seen.server) === plain(socket.remoteAddress) &&
    seen.client_port === socket.localPort &&
    seen.server_port === socket.remotePort;
  if (!same && !isGithubService(plain(seen.server), where.env, where.platform)) {
    throw new Error("Refusing to run: the database server is not on this computer. It answers on a local address through a tunnel, proxy or container.");
  }
}

/** @param {string} connectionString */
async function connect(connectionString) {
  const client = new pg.Client({ connectionString, connectionTimeoutMillis: 5000 });
  await client.connect();
  return client;
}

/**
 * Checks every server an address can mean. `localhost` is both 127.0.0.1 and ::1, which two programs can share:
 * all that answer must be here. Asks the server's "postgres" database, as the named one may not exist yet.
 * @param {string} address one that erasableDatabaseUrl accepted
 * @param {{ open?: (url: string) => Promise<any>, resolveLocalhost?: () => Promise<string[]> }} [how] for tests
 */
export async function assertLocalServer(address, how = {}) {
  const open = how.open ?? connect;
  const resolveLocalhost = how.resolveLocalhost ?? (async () => (await lookup("localhost", { all: true })).map((entry) => entry.address));
  const host = new URL(address).hostname.replace(/^\[|\]$/g, "");
  const hosts = host === "localhost" ? [...new Set(["127.0.0.1", "::1", ...(await resolveLocalhost())])] : [host];
  let answered = 0;
  for (const one of hosts) {
    if (!isLoopback(one)) throw new Error(`Refusing to run: "${host}" leads to ${one}, not to this computer.`);
    const url = new URL(address);
    url.hostname = one.includes(":") ? `[${one}]` : one;
    url.pathname = "/postgres";
    url.search = "";
    let client;
    try {
      client = await open(url.toString());
    } catch (error) {
      const code = /** @type {{ code?: string }} */ (error)?.code;
      if (code === "ECONNREFUSED") continue;
      throw new Error(`Refusing to run: could not check which server answers on ${one} (${code ?? "no answer"}).`);
    }
    try {
      await assertServerIsHere(client);
      answered++;
    } finally {
      await client.end();
    }
  }
  if (answered === 0) throw new Error("Refusing to run: no database server answers on this address.");
}
