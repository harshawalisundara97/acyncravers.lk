// Run by prisma.config.ts, which can't wait for a connection itself. Addresses come in CHECK_DATABASE_URLS, never as arguments.
import { assertLocalServer } from "../src/lib/local-server.mjs";

try {
  const addresses = JSON.parse(process.env.CHECK_DATABASE_URLS ?? "[]");
  if (addresses.length === 0) throw new Error("Refusing to run: no address to check.");
  for (const address of addresses) await assertLocalServer(address);
} catch (error) {
  console.error(error instanceof Error ? error.message : "Refusing to run: the check failed.");
  process.exitCode = 1;
}
