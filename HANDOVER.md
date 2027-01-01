# Handover

> 1 January 2027. Written so a new session can carry on without the old conversation.
> The repository is public, so security items and the state of the live site are not described here. They are in `docs/testing/PRODUCTION_SECURITY_FINDINGS.local.md`, on the owner's computer only. Never commit it.

## Project

| | |
|---|---|
| What | acyncravers.lk (Async Ravers), a marketplace where Sri Lankan shops sell rave and festival goods. Sellers pay a monthly plan; customers pay cash on delivery |
| Repository | https://github.com/harshawalisundara97/acyncravers.lk (public) |
| Stack | Next.js 16, TypeScript, Tailwind, Prisma 7 with PostgreSQL, Auth.js, Vitest, Playwright |
| Base | `main` at `b799fa8`, all four GitHub checks passed. The owner wants all work on `main` only |
| State | Code ready for review. **Not ready for Production** |

## This session

Fixed: search in any word order, shorter test-mode log, upload limit, dates, `robots.txt` and `sitemap.xml`, one Node version, cart total, shop copy, skip link and headings. Rehearsed the nine database migrations locally. Everything is explained in [PRODUCTION_REMEDIATION_REPORT.md](docs/testing/PRODUCTION_REMEDIATION_REPORT.md).

Run `git status` and `git log` first to see whether this work has been committed.

- **New:** `src/lib/search.ts`, `src/lib/dates.ts`, `src/lib/seo.ts` and their tests, `src/app/robots.ts`, `src/app/sitemap.ts`, `tests/db/search.test.ts`, `docs/DATABASE_RELEASE_PLAN.md`, the remediation report, this file
- **Changed:** search, cart, dates, headers, uploads, notifications and their tests. No source file was deleted
- **Not part of this work:** `docs/product-research/`. The owner has not decided whether to publish it. Leave it alone

## Test results

All run on this computer on 1 January 2027, on the finished code.

| Check | Result | Exit code |
|---|---|---|
| Lint | No problems | 0 |
| TypeScript | No errors | 0 |
| Unit | 813 of 813, in 81 files | 0 |
| Database, real PostgreSQL | 65 of 65, in 6 files | 0 |
| Production build | Built | 0 |
| Browser test, normal setup (development server) | 1 of 1, 1.3 minutes | 0 |
| Same browser test on a production build | 1 of 1, 29 seconds | 0 |
| Page check on a build with live settings: 16 public pages at 1280, 768, 390 and 360 px, plus access and search engine rules | 19 of 19 | 0 |
| Migration rehearsal | Passed, see the [release plan](docs/DATABASE_RELEASE_PLAN.md) | 0 |

**Two earlier runs of the browser test failed** (exit 1, 10-minute limit). In the first, the computer was overloaded and pages took up to 49 seconds. In the second, every step passed until the last page, `/admin/orders/<number>`, hung in a helper step of the development server. The page's code was not changed, and it opened normally in both later runs. The likely cause is low memory (8 GB, already swapping), but that is not proven. If it returns, run the test with nothing else open.

## Blockers

Accounts (Cloudinary, Resend, Notify.lk), a Preview database, the domain, paid hosting plans, business registration and legal text. The full list is in the report, section 9.

## Exact next task

1. Ask the owner to deal with item 1 of the local findings file, if it is still open.
2. If this work is not in `git log` yet, ask for approval to commit it on `main`. Leave out `docs/product-research/` and `*.local.md`.
3. Then create the Preview database, following [DATABASE_RELEASE_PLAN.md](docs/DATABASE_RELEASE_PLAN.md).

## Rules and decisions

- No commit, push, merge, branch switch or deploy without the owner's approval.
- Do not push the local branch `fix/T-24-T-33-launch-hardening` until the owner says so.
- Never run migrations on a hosted database without approval. Never send real email or SMS.
- Decisions waiting for the owner: email verification (D3), full content policy (D4), deletion rule (D5), home page pictures (D6). See [QA_FIX_PLAN.md](docs/QA_FIX_PLAN.md).
- The owner decided against a CAPTCHA. Live card payments stay locked.
- Upload limit: 300 an hour for each account, chosen in this session.

## Setup

Needs Node 22 and a local PostgreSQL.

```bash
npm ci
```
```bash
npx prisma migrate deploy
```
```bash
npm run dev
```

Checks: `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:db`, `npm run build`, `npm run test:e2e`. The database test erases `acyncravers_test`, and the browser test erases `acyncravers_e2e`. Both refuse other names.

Settings (names only, in `.env`): `DATABASE_URL`, `AUTH_SECRET`, `NEXT_PUBLIC_SITE_URL`, `NOTIFICATIONS_MODE`, `PAYHERE_MODE`, `CRON_SECRET`, `CLOUDINARY_*`, `NOTIFY_LK_*`, `RESEND_API_KEY`, `EMAIL_FROM`, `PLATFORM_BANK_DETAILS`, `HELP_WHATSAPP`, `HELP_EMAIL`, `AUTH_GOOGLE_*`. See `.env.example`.

## To continue

> Start a new Claude session using another account, open the same GitHub repository, read CLAUDE.md, HANDOVER.md, PROGRESS.md, IMPLEMENTATION_PLAN.md, and PROJECT_MAP.md, inspect the latest commit and Git status, and continue from the exact next task without repeating completed work.

Another computer sees only what has been pushed. `docs/product-research/` and the local findings file stay on the owner's computer.
