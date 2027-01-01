# Progress

> Where the work stands now. The queue is [TASK.md](TASK.md); the rules are in [CLAUDE.md](CLAUDE.md).
> **Last updated:** 2027-01-01 · **Based on:** `cd20784` on `main`

## Resume here

**CURRENT TASK:** none in progress. TASK-001 (engineering workflow) is finished.

**NEXT ACTION**
1. Run `git status -sb`. The TASK-001 commit was made locally; if it is still ahead of `origin/main`, pushing it needs the owner's approval.
2. Run `npm run test:e2e` once with little else open; it could not start during TASK-001 (see below).
3. Start TASK-002 (packages with published security advisories).

**Blocked on the owner:** see the BLOCKED part of [TASK.md](TASK.md). The first three are TASK-007 (owner item P0-1), TASK-008 (Preview database) and the slow outside items: domain, business registration, lawyer, Cloudinary, Notify.lk and Resend accounts.

## Project state

- **Not ready for Production.** The code is in good shape; accounts, a hosted rehearsal, the domain and legal text are missing. Full picture: [remediation report](docs/testing/PRODUCTION_REMEDIATION_REPORT.md).
- Every planned feature for the cash-on-delivery launch is built and on `main`. The live site on Vercel still runs an older version.
- Built but never tried with the real service: uploads, SMS, email, PayHere. Checks to run: [KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md#manual-checks-waiting-for-accounts).
- Production is expected to need nine migrations before the next deploy: [DATABASE_RELEASE_PLAN.md](docs/DATABASE_RELEASE_PLAN.md).
- The owner's local `acyncravers` database was four migrations behind when last checked: run `npx prisma migrate deploy` before using the app locally.

## Last verified checkpoint

2027-01-01, `cd20784` plus the workflow files (no change in `src/`):

| Check | Result |
|---|---|
| Lint, types, production build | Pass |
| Unit tests | 820 of 820, in 82 files |
| Database tests | 65 of 65, in 6 files |
| Migrations match `schema.prisma` (new CI step) | Pass; also proven to fail on a waiting migration and on a schema difference |
| Workflow files | Valid YAML and shell syntax; not run on GitHub yet |
| Browser test, this computer | **Failed twice:** the development server did not start within 5 minutes. No page was tested. Other programs had the computer at load 20 to 40 with swap nearly full |
| Browser test, GitHub | Passed on `cd20784`, which has the same app code |

If the browser test fails like this again, close other programs (a virtual machine was running) and repeat it.

## Current task details

TASK-001, files changed: `CLAUDE.md`, `PROGRESS.md`, `TASK.md`, `.claude/commands/` (3), `.github/workflows/` (`ci.yml` changed; `security.yml`, `deploy.yml` new), `docs/CI_CD.md`, `docs/DECISIONS.md`, `docs/KNOWN_ISSUES.md`, notes in `docs/IMPLEMENTATION_PLAN.md`, `docs/QA_FIX_PLAN.md`, `docs/LAUNCH_CHECKLIST.md`, `docs/PROJECT_MAP.md`. The old `PROGRESS.md` and `HANDOVER.md` are in `docs/archive/`, complete.

Not verified: the three workflows on GitHub (they run there only after a push), and the deploy workflow as a whole (needs the setup in [CI_CD.md](docs/CI_CD.md)). The first package security run is expected to fail until TASK-002 is done.

## Milestones

| Date | What | Commit |
|---|---|---|
| 2027-01-01 | TASK-001: task queue, progress memory, `/idea`, `/continue`, package check, deploy workflow | the commit that added `TASK.md` |
| 2027-01-01 | Demo site on its own Supabase database, local only | `cd20784` |
| 2027-01-01 | Search in any word order, dates, robots and sitemap, upload limit | `051179e` |
| 2027-01-01 | Security headers, upload limits, error pages | `b799fa8` |
| 2026-12-30 | Shop suspension, shop contact, policy pages; marketplace simulation defects fixed | `172b72a` |
| 2026-12-25 | GitHub checks, password reset, phone menu, Lost & Found | `30f400b` |

Older history: Git, and [IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) for each `T-` task.
