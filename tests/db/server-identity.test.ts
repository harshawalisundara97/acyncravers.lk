import { type AddressInfo, connect, createServer } from "node:net";
import { describe, expect, it } from "vitest";
import { assertLocalServer } from "../../src/lib/local-server.mjs";
import { testDatabaseUrl } from "./test-database";

/** The same check on a real server, and through a real relay: the relay does what a tunnel to a hosted database does. */
describe("server on this computer", () => {
  it("is accepted directly", async () => {
    await expect(assertLocalServer(testDatabaseUrl())).resolves.toBeUndefined();
  });

  // GitHub's checks reach their database through such a relay, so there it is allowed.
  it.skipIf(process.env.GITHUB_ACTIONS === "true")("is refused through a relay", async () => {
    const url = new URL(testDatabaseUrl());
    const target = { host: url.hostname.replace(/^\[|\]$/g, ""), port: Number(url.port) };
    const relay = createServer((near) => {
      const far = connect(target);
      near.pipe(far).pipe(near);
      for (const socket of [near, far]) socket.on("error", () => (near.destroy(), far.destroy()));
    });
    await new Promise<void>((done) => relay.listen(0, "127.0.0.1", done));
    url.hostname = "127.0.0.1";
    url.port = String((relay.address() as AddressInfo).port);
    try {
      await expect(assertLocalServer(url.toString())).rejects.toThrow(/not on this computer/);
    } finally {
      relay.close();
    }
  });
});
