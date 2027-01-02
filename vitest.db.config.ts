import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/** Real-database tests (`npm run test:db`): server actions against a throwaway Postgres database ending in _test. */
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    globalSetup: ["./tests/db/global-setup.ts"],
    setupFiles: ["./tests/db/setup.ts"],
    include: ["tests/db/**/*.test.ts"],
    fileParallelism: false,
    // Password hashing is slow on purpose: several at once pass the default 5 s on a busy computer.
    testTimeout: 30_000,
  },
});
