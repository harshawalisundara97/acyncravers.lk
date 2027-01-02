# Docker-free migration report

Date: 2027-01-02. Based on `main` at `6bcc212` plus the work now in `7770684` (MIG-010, then TASK-081).

**Result: nothing on the owner's computer needs Docker for this project.** Development, tests, the demo, database
commands and builds all ran with Docker Desktop closed. Production was not touched, and no Docker resource was
started, changed or deleted.

## 1. Original Docker dependencies

| Where | Used for | Now |
|---|---|---|
| `scripts/demo/cli.ts` (`demo:setup-local`) | `docker run` of Supabase's PostgreSQL image on port 55440 | Replaced |
| `.env.demo.old-docker` (ignored by Git) | Settings of that container | Not used; kept for rollback |
| `tests/db/test-database.ts` | Accepted a host named `postgres`, as in a container network | Removed; only this computer is accepted |
| `.github/workflows/ci.yml` | `postgres:16` service on GitHub's machines | Kept. It uses nothing on this computer |

There is no Dockerfile, Compose file, dev container or other script that calls Docker.

## 2. Replacements

| Need | Handled by |
|---|---|
| Site, build | Node.js 22 and npm |
| Development, database tests, browser test | The PostgreSQL 15 server of this computer, port 5432, one database each |
| Demo | Its own PostgreSQL 15 server in `.pgdata-demo/`, port 55440, running only when wanted |
| Browser tests | Playwright's Chromium |
| Uploads, email, SMS | Cloudinary, Resend, Notify.lk. Tests use a stand-in for the first and only log the others |

Supabase is not needed. The demo can still be moved there later ([report](SUPABASE_DEMO_SETUP_REPORT.md)).

## 3. Files changed

| File | Change |
|---|---|
| `scripts/demo/cli.ts`, `scripts/demo/roles.sql`, `package.json`, `.gitignore` | MIG-010: native demo server, `demo:db-up`, `demo:db-down` |
| `scripts/demo/cli.ts`, `src/lib/demo.ts`, `src/lib/demo-reset.ts` (+ test) | TASK-081: accepts only the server in this project's folder; stricter reset; starts in shells without a language setting; a failed setup cleans up after itself |
| `src/lib/local-database.mjs` (+ test) | New: checks the address and the Prisma command |
| `src/lib/local-server.mjs` (+ test), `scripts/check-local-server.mjs` | New: ask the server itself whether it is on this computer |
| `prisma.config.ts`, `scripts/prisma-dev.mjs` | Prisma commands that can erase data go through both checks |
| `tests/db/global-setup.ts`, `tests/db/test-database.ts`, `e2e/e2e-env.mjs`, `e2e/start-server.mjs` | Use both checks before wiping their database |
| `tests/db/server-identity.test.ts` | New: the server check on a real server, directly and through a relay |
| `.vercelignore` | The demo database and demo build are never uploaded by a manual deploy |
| `.env.example` | Describes the two optional test addresses |

## 4. Native services

PostgreSQL 15 (`brew install postgresql@15`; 15.17 was used) and Node.js 22. Nothing was installed for this work.

## 5. Database isolation

| Environment | Address comes from | Database | What can erase it |
|---|---|---|---|
| Development | `DATABASE_URL` in `.env` | `acyncravers`, port 5432 | `db:reset`; `db:migrate` can ask to |
| Database tests | `TEST_DATABASE_URL`, else derived | `acyncravers_test`, port 5432 | `test:db` |
| Browser test | `E2E_DATABASE_URL`, else derived | `acyncravers_e2e`, port 5432 | `test:e2e` |
| Demo | `.env.demo` | `postgres`, port 55440, own server | `demo:reset -- --yes` |
| Production | Vercel settings | Neon | Nothing in the npm scripts. Releases use `migrate deploy`. See the limits below |

### What is checked

| Check | Applies to |
|---|---|
| Address: this computer, written as `localhost`, `127.0.0.1` or `[::1]`; a name starting with `acyncravers` (ending in `_test` or `_e2e` for tests); no option that could lead elsewhere | `db:reset`, `db:migrate`, `test:db`, `test:e2e`, and Prisma's `migrate reset`, `migrate dev`, `db push`, `db execute` |
| `--url` is checked like `DATABASE_URL`; the npm commands refuse `--url` and `--config` | The Prisma commands |
| Options may stand anywhere, and a Prisma command that is not known to be harmless is checked too | The Prisma commands |
| Server: it must see the same connection, port included, as this computer does. Behind a tunnel, proxy or container it does not. For `localhost`, both 127.0.0.1 and ::1 are asked | All of the above, and every local demo command that connects |
| Demo on this computer: port 55440 on 127.0.0.1, and the server keeps its data in `.pgdata-demo/` | `demo:*` |
| Demo data: the demo admin is the only admin. An empty database is refused | `demo:reset` |
| Demo on Supabase: the project must also be named with `--confirm-db` | `demo:reset` |

### History of the gaps

The first round closed these: the browser test did not check that its server was local; `db:reset` and `db:migrate`
checked nothing; the database tests accepted any name ending in `_test`; the demo commands trusted whatever answered
on port 55440. A review the same day found that this was **not** enough, although this report said so: `--url` and a
`--config` between the command words went past the check, `db execute` was not covered, a tunnel looked local, and
`demo:reset` accepted a database without users. The second round closed those. Each has a regression test.

### Limits: what is not protected

- **Another settings file.** `npx prisma … --config <other file>`, typed by hand, never loads this project's checks.
  Confirmed with `--help`. The project can't prevent it; the npm commands refuse the option.
- **Other tools.** `psql`, Prisma Studio, a database program or a script with a hosted address are not covered.
- **Commands left open on purpose,** because releases and setup need them on hosted databases: `migrate deploy`,
  `migrate resolve`, `db seed`. They don't erase tables by themselves, but they write, and a migration can contain any SQL.
- **The server check** trusts the server's answer and would miss a tunnel whose own port happens to be the same number.
  Prisma connects again after the check, so a server swapped in between is not noticed.
- **GitHub's checks** reach PostgreSQL through a container network, which is allowed only there (`GITHUB_ACTIONS` on
  Linux). It passed there on 2027-01-03. There, any server in Docker's private address range is trusted.
- **A hosted Supabase demo** has never been tried. There, the safety of `demo:reset` rests on the last two table rows.
- PostgreSQL in a local container is now refused, which is intended.

**Versions:** this computer has 15.17, GitHub tests on 16. Neon's version is not recorded and was not read, because that
means connecting to Production. The migrations are plain SQL without extensions, and the same tests are written to run on both. → TASK-082

## 6. Test results

One computer, 2027-01-02, Docker Desktop closed. No hosted database was contacted. In the first round, attempts on one
ran the real commands with made-up `.invalid` addresses, which can't exist. In the second, they used pure functions,
made-up connections, or Prisma's `--help` with such an address.

**After the second round (the current code).** The suites that wipe a database ran on a temporary PostgreSQL 15.17
server, removed afterwards. No existing database was migrated or reset.

| Check | Result |
|---|---|
| Lint, type check, production build | Passed |
| Guard tests (4 files, part of the unit tests) | 38 passed |
| Unit tests | 931 passed |
| Database tests | 131 passed, 2 of them on the server check |
| Browser journey (`test:e2e`) | 1 of 1 passed |
| Demo from nothing (setup, migrate, seed, check, build) and its journey, in a copy of the project | 1 of 1 passed |
| The existing demo: start, check, stop | Passed |
| `demo:reset` without `--yes` | Refused |
| `demo:reset` erasing and refilling | **Not run again.** Its new checks are tested with made-up connections |

**On GitHub (`b47c9b0`, 2027-01-03).** All four jobs of the checks passed, with PostgreSQL 16: 931 unit tests, 130 database
tests, the build and the browser journey. The relay test is skipped there, because GitHub's own database is reached through
one. The database job first hung in its setup step and ran out of time before any test; run again unchanged, it passed. The cause is unknown, as GitHub kept no log.

**After the first round.** Unit 907, database 129, both browser journeys, build, lint and types passed. So did a whole
demo cycle with a real reset, a setup that fails halfway, and the development server (`/`, `/shop`, `/sign-in`, `/cart`,
`/events`: 200 without errors). That demo cycle used a newly made database; the owner's demo data was put back unchanged.

`/rentals` logged a missing column in development. The local `acyncravers` database is four migrations behind, as
PROGRESS.md already says. The tests use up-to-date databases and are not affected.

## 7. Does it work with Docker Desktop closed?

Yes. Its engine and socket were absent during every check above.

## 8. Remaining Docker dependencies

None on this computer. GitHub's checks use a `postgres:16` service, which is allowed.

## 9. Docker storage of this project

Read from Docker's logs, because listing needs the engine running. It was not started.

| Resource | This project's | Size |
|---|---|---|
| Container | `acyncravers-demo-db`, stopped on 2027-01-01 and not seen since. May already be gone | Unknown |
| Image | None of its own. The Supabase PostgreSQL image is also used by another project: keep it | Not reclaimable here |
| Volumes | None | 0 |
| Networks | None; it used Docker's default network | 0 |

Expect little: only the container's own data. Docker's total size belongs almost entirely to other projects.

## 10. Next steps

1. Bring the development database up to date: `npx prisma migrate deploy`. It adds four migrations and erases nothing.
2. Tell which PostgreSQL version Neon runs (TASK-082).
3. Decide about `.env.demo.old-docker`.
4. Next time Docker is open for another reason, look for the container with
   `docker ps -a --size --filter name=acyncravers-demo-db`. Removing it needs separate approval.

**Rollback:** `git revert` the commit `7770684`.
The demo data is made by a script, so nothing is lost either way.
