import "dotenv/config";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { defineConfig } from "prisma/config";
import { prismaTargets } from "./src/lib/local-database.mjs";

// A command that can erase a database runs only on this project's own, on a server on this computer.
const targets = prismaTargets(process.argv, process.env["DATABASE_URL"], fileURLToPath(new URL("./prisma.config.ts", import.meta.url)));
if (targets) {
  const check = spawnSync(process.execPath, [fileURLToPath(new URL("./scripts/check-local-server.mjs", import.meta.url))], {
    env: { ...process.env, CHECK_DATABASE_URLS: JSON.stringify(targets) },
    encoding: "utf8",
    timeout: 20_000,
  });
  if (check.status !== 0) throw new Error(check.stderr.trim() || "Refusing to run: could not check the database server.");
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env["DATABASE_URL"],
  },
});
