import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    // Each worker loads a simulated browser. On an overloaded 8 GB computer some missed Vitest's fixed time to start
    // (TASK-073); four need less memory than one per core and take about as long.
    maxWorkers: Math.min(4, Math.max(1, availableParallelism() - 1)),
    include: ["src/**/*.test.{ts,tsx}"],
    // On a busy computer even a small test can pass the default 5 s.
    testTimeout: 30_000,
  },
});
