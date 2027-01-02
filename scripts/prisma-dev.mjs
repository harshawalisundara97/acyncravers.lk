// `npm run db:migrate` and `npm run db:reset`: Prisma on this project's development database, and on no other.
// Takes no --url or --config, and always names this project's settings file, where the checks are.
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { refuseOverrides } from "../src/lib/local-database.mjs";

const args = process.argv.slice(2);
try {
  refuseOverrides(args);
  const root = fileURLToPath(new URL("..", import.meta.url));
  const { status } = spawnSync("npx", ["prisma", ...args, "--config", fileURLToPath(new URL("../prisma.config.ts", import.meta.url))], { cwd: root, stdio: "inherit" });
  process.exitCode = status ?? 1;
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
