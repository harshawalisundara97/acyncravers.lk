# Supabase demo setup report

Date: 2027-01-01. Based on `main` at `051179e`.

**Status: the demo works on this computer, on Supabase's own PostgreSQL image. No hosted Supabase project exists yet,
so nothing has been tested against one. Work on the demo stopped here on 2027-01-01 at the owner's request: the
Supabase account has no free place left for another active project.** What only you can create is in [section 9](#9-how-to-run-the-demo).

**Update 2027-01-02 (Docker-free, MIG-010).** `demo:setup-local` no longer uses Docker: it initialises an isolated native PostgreSQL 15 cluster in `.pgdata-demo/` (port 55440) and recreates Supabase's `anon`/`authenticated`/`service_role` roles (`scripts/demo/roles.sql`) so the lock-down check stays meaningful. New `npm run demo:db-up` / `demo:db-down` start and stop it on demand. Re-verified with Docker **not running**: typecheck, lint, 900 unit tests, `demo:migrate` (34 tables, web API closed), `demo:seed`, `demo:check` (both addresses connect), and the full `demo:test` browser journey (1/1) — all passed on native PostgreSQL 15.17. Section 9's "on this computer" steps below are updated; the hosted-Supabase path is unchanged, except that `demo:reset` there now also needs `--confirm-db <project ref>`.

## 1. Existing architecture

| Area | Finding |
|---|---|
| App | Next.js 16 (App Router), Prisma 7 with the standard `pg` driver, one client in `src/lib/db.ts` |
| Database | Production uses Neon. No Neon driver or Neon-only code: the app needs only a PostgreSQL address in `DATABASE_URL` |
| Schema | 21 migrations of plain SQL, no extensions, one trigger (shop ledger rows can't be changed or deleted) |
| Sign-in | Auth.js with signed cookies and bcrypt passwords in the app's own tables. Supabase Auth is not needed |
| Uploads | Browser to Cloudinary with a signature from the server. Supabase Storage is not needed |
| Background work | One daily job (`/api/cron/subscriptions`), protected by `CRON_SECRET` |
| Messages and payments | Email and SMS are only logged unless `NOTIFICATIONS_MODE=live`. Card payments are off without PayHere keys |

Main risks found: a demo command picking up another environment's settings from `.env`, and Supabase's web API being
able to serve the app's tables. Both are handled in section 3.

## 2. Supabase compatibility

- **Migrations:** all 21 apply unchanged to an empty Supabase PostgreSQL 15.20 database. No schema change was needed.
- **Connections:** the site should use the *transaction pooler* (port 6543); migrations and demo data the *session
  pooler* (port 5432). The direct address is IPv6-only on the free plan. The app's row locks and transactions, and how
  Prisma's `pg` adapter sends queries, suit the transaction pooler, but that pooler could not be tried locally.
- **Encryption:** `sslmode=require` alone failed against a private certificate authority. `sslmode=verify-full` with
  Supabase's certificate file (`sslrootcert=`) is the setting to use, and worked in the rehearsal.
  `uselibpqcompat=true&sslmode=require` also connects, but doesn't check who is answering.
- **Web API:** on the Supabase image — and on the native demo cluster, which recreates the same three roles via `scripts/demo/roles.sql` — new tables were open to Supabase's `anon`, `authenticated` and `service_role` roles by
  default. Newer hosted projects may differ. The demo's migrate command closes them either way and then checks.
- **Free plan:** 500 MB, no automatic backups, and paused after a week without use.

Sources: Supabase's guides on [connecting](https://supabase.com/docs/guides/database/connecting-to-postgres),
[Prisma](https://supabase.com/docs/guides/database/prisma),
[SSL](https://supabase.com/docs/guides/platform/ssl-enforcement) and
[securing the API](https://supabase.com/docs/guides/api/securing-your-api).

## 3. Changes

| File | Purpose |
|---|---|
| `src/lib/demo.ts` (+ test), `src/lib/db.ts` | When `DEMO_SITE=true`, the app starts only on the database named in `DEMO_DATABASE`, which must be Supabase or local. It also refuses the Production deployment, live messages and live payments. Without `DEMO_SITE` it does nothing |
| `src/components/layout/demo-banner.tsx`, `src/app/layout.tsx` | "Demo site" notice on every page of a demo only |
| `scripts/demo/cli.ts` | The `npm run demo:*` commands. They read `.env.demo` only, blank every other known setting, and refuse a secret that is also in `.env` |
| `scripts/demo/seed.ts`, `data.ts` | The made-up data. Orders go through the app's own checkout and accounting code |
| `scripts/demo/lock-down.sql` | Closes the tables to Supabase's web API. Deliberately not a Prisma migration, so it never reaches Neon |
| `scripts/demo/roles.sql` | Recreates Supabase's `anon`/`authenticated`/`service_role` roles on the native demo cluster so the lock-down check is meaningful. Run once by `demo:setup-local` |
| `scripts/demo/env.example` | Settings template without values |
| `tests/demo/journey.spec.ts`, `playwright.demo.config.ts` | Browser test of the demo |
| `package.json`, `.gitignore`, `eslint.config.mjs`, `tsconfig.json` | The commands, and a separate build folder (`.next-demo`) |

No migration was added or changed, and Neon support is unchanged.

## 4. Environment variables (names only)

All in `.env.demo`, which Git ignores.

- **Required:** `DEMO_SITE`, `DEMO_DATABASE`, `DATABASE_URL`, `DIRECT_URL`, `NEXT_PUBLIC_SITE_URL`, `AUTH_SECRET`,
  `CRON_SECRET`, `DEMO_PASSWORD`
- **Keep as in the template:** `NOTIFICATIONS_MODE`, `PAYHERE_MODE`, `PLATFORM_BANK_DETAILS`
- **Optional, for uploading by hand:** `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, from a
  separate Cloudinary account

No Supabase API key is used anywhere, so there is none to leak.

## 5. Migration and seed results

| Check | Result |
|---|---|
| 21 migrations on an empty database | Applied, 34 tables |
| Tables open to Supabase's web API | Most before the lock-down, none after. All three roles were refused when reading users |
| Seed | 10 accounts, 4 open shops, 1 waiting application, 22 products (1 draft), 10 orders |
| Shop parts of those orders | 3 pending, 1 confirmed, 3 shipped, 4 delivered, 1 cancelled |
| Stock, totals, emails | No negative stock, no wrong total, every address ends in `.invalid` |
| Seeding twice | Refused. `demo:reset` erases and refills, and asks for `--yes`; on hosted Supabase also for `--confirm-db <project ref>` |
| Wrong target | Refused for the normal development database, a Neon address, live messages and a reused secret |

One delivered order has no cash recorded on purpose, so the admin has something to chase.

## 6. Demo accounts

| Role | Email (`@demo.acyncravers.invalid`) |
|---|---|
| Admin | `admin` |
| Sellers with open shops | `seller-lumen`, `seller-bass`, `seller-shade`, `seller-breeze` |
| Seller waiting for approval | `seller-pending` |
| Customers | `customer-one`, `customer-two`, `customer-three`, `customer-four` |

All share one password: `DEMO_PASSWORD` in `.env.demo`. It is not written anywhere else. Pass it on privately, and use
it nowhere else. Coupon: `DEMO10`. Pictures are drawn by the seed and say "DEMO PLACEHOLDER", so no photo rights apply.

## 7. Test results

| Check | Database | Result |
|---|---|---|
| Demo journey (`npm run demo:test`) | Supabase image | 1/1 passed |
| The project's own browser test (`npm run test:e2e`) | Supabase image | 1/1 passed |
| Database tests (`npm run test:db`) | Supabase image | 65/65 passed |
| Database tests | Normal local PostgreSQL | 65/65 passed |
| Unit tests | None | 820/820 passed |
| Lint, type check, normal build, demo build | | Passed |

Two things needed a second run. Three password-reset tests first ran into their 5-second limit while five jobs ran at
once; they passed when run alone. The demo journey failed twice while it was being written, because of wrong
expectations in the test, not faults in the site. The project's own browser test and the Supabase-image database tests
ran before one last tightening of the address check in `src/lib/demo.ts`, which does nothing outside a demo; everything
else in the table ran after it.

The demo journey covers, in a real browser: admin sign-in; seller registration, application and approval; plan payment;
delivery fee; publishing; customer registration, search, cart and cash order; confirm, ship, deliver and record cash;
commission; the admin's order and finance pages; and a phone-width check. Failure cases:

- The same order sent from two tabs at once made one order.
- Two customers going for the last item: one got it, the other saw an error, and stock ended at 0.
- An admin cancellation put the item back in stock.
- Customers and sellers were kept out of admin pages, and strangers and other shops out of the order.
- After sign-out, the Back button and the next person on the same browser did not show the order.

## 8. Limitations

- Not tested on hosted Supabase: the transaction pooler, its real certificate, speed, and its PostgreSQL version.
- The browser tests use a stand-in for Cloudinary. Without a demo Cloudinary account, a new shop application, a payment
  slip or a photo can't be uploaded by hand. The seeded waiting application can still be approved.
- Emails and SMS are only logged, so they can't be shown arriving.
- `demo:test` leaves its own test rows behind. Run `demo:reset` afterwards.
- `demo:setup-local` creates an isolated native PostgreSQL 15 cluster in `.pgdata-demo/` (no Docker). It needs PostgreSQL 15's tools on this computer (`brew install postgresql@15`, or set `DEMO_PG_BINDIR` to their bin folder).

## 9. How to run the demo

### On this computer (ready now)

`.env.demo`, the native demo database in `.pgdata-demo/` and the demo data are already in place. **No Docker is needed.**

1. `npm run demo:db-up` (only when the database is stopped, e.g. after a restart)
2. `npm run demo:build` (only after code changes)
3. `npm run demo:start`, then open http://localhost:3200
4. `npm run demo:db-down` when you are done, to free the memory

To start over (refill the data): `npm run demo:reset -- --yes`. To remove it entirely: `npm run demo:db-down`, then delete the `.pgdata-demo/` folder and `.env.demo`.

### On hosted Supabase (needs you)

1. Create a **new** Supabase project used for nothing else. Region: Singapore. Free plan is enough. Save the database
   password in your password manager.
2. Turn off the Data API in the project's API settings.
3. Download the SSL certificate from the database settings, and save it outside the repository.
4. Keep the local settings: rename `.env.demo` to `.env.demo.local-db` (Git ignores it too). Copy
   `scripts/demo/env.example` to `.env.demo` and fill it in yourself. `DEMO_DATABASE` is the project ref. Copy both
   pooler addresses from **Connect**. Don't paste passwords into a chat.
5. Run `npm run demo:check`, `npm run demo:migrate`, `npm run demo:seed`, `npm run demo:build`, `npm run demo:start`.
   The first check reports 0 tables.

### Vercel Preview (proposal, nothing changed)

It can be done safely, after the hosted steps work locally. Proposed setup, each step needing your approval:

1. List the **names** of the project's Preview variables. Any that are shared with Production, Cloudinary included, need
   a Preview-only value.
2. Add section 4's variables for **Preview only**, with new secrets, `NEXT_PUBLIC_SITE_URL` set to the preview address,
   and the transaction pooler address. Leave out `DIRECT_URL` and `DEMO_PASSWORD`: migrations and demo data are run from
   this computer.
3. Turn on Vercel Authentication for Preview deployments, so only people you allow can open it.
4. Create it with `vercel deploy` **without** `--prod`. No branch or push is needed.

If `DATABASE_URL` still pointed to Neon, the demo would refuse to start instead of using it. To settle first: how the
certificate file reaches Vercel (it must ship with the build for `verify-full`), and whether the daily job runs on
Preview; [Vercel's page](https://vercel.com/docs/cron-jobs) mentions only the production deployment.
Variable changes reach [new deployments only](https://vercel.com/docs/environment-variables).

## 10. Production untouched

- No command in this work connected to Neon or changed it: no migration, no data read or copied.
- No Vercel, Cloudinary, Neon or Supabase setting was changed, and no external account was created.
- `.env` and `.env.local` were not changed. Without `DEMO_SITE`, the normal build contains no demo notice.
- No branch was created or switched, and nothing was deployed during the work.
