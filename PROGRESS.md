# Progress

> Where the work stands now. The queue is [TASK.md](TASK.md); the rules are in [CLAUDE.md](CLAUDE.md).
> **Last updated:** 2027-01-02 · **Based on:** `ae89f8c` on `main`

## Resume here

**CURRENT TASK:** none in progress. TASK-081 (no Docker on this computer, safer database commands with [known limits](docs/testing/DOCKER_FREE_MIGRATION_REPORT.md#limits-what-is-not-protected)) is finished and committed locally as `7770684`, not pushed: [report](docs/testing/DOCKER_FREE_MIGRATION_REPORT.md). No READY task is left.

**NEXT ACTION**
1. Run `git status -sb`. TASK-081 is in `7770684`, not yet on GitHub. Everything up to TASK-079 is in `ae89f8c`, on GitHub too. The limit of 4 unit test workers (`vitest.config.mts`) followed in `f915534`. Ask the owner before committing or pushing.
2. Ask the owner for one of the BLOCKED items, or to approve an idea from the BACKLOG.
3. Check free disk space before builds: the computer's disk was full on 2027-01-02 and stopped one test run.

**Blocked on the owner:** see the BLOCKED part of [TASK.md](TASK.md). The first three are TASK-007 (owner item P0-1), TASK-008 (Preview database) and the slow outside items: domain, business registration, lawyer, Cloudinary, Notify.lk and Resend accounts.

## Project state

- **Not ready for Production.** The code is in good shape; accounts, a hosted rehearsal, the domain and legal text are missing. Full picture: [remediation report](docs/testing/PRODUCTION_REMEDIATION_REPORT.md).
- Every planned feature for the cash-on-delivery launch is built and on `main`. The live site on Vercel still runs an older version (`e6cc496`, 21 December 2026).
- Built but never tried with the real service: uploads, SMS, email, PayHere. Checks to run: [KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md#manual-checks-waiting-for-accounts).
- Production is expected to need nine migrations before the next deploy: [DATABASE_RELEASE_PLAN.md](docs/DATABASE_RELEASE_PLAN.md).
- The owner's local `acyncravers` database was four migrations behind when last checked: run `npx prisma migrate deploy` before using the app locally.

## Last verified checkpoint

2027-01-02, `6bcc212` plus TASK-081 with the fixes of AUD-020: every check passes, with Docker closed. Not repeated since: a real `demo:reset`. Results, failures and what was not covered: [AUDIT_LOG.md](AUDIT_LOG.md#4-test-results).

The browser test builds the site itself and takes about a minute. Run it alone: the build needs the memory.

Not verified: the workflows on GitHub since they changed (they run only after a push), and the deploy workflow as a whole (needs the setup in [CI_CD.md](docs/CI_CD.md)).

## Milestones

| Date | What | Commit |
|---|---|---|
| 2027-01-02 | TASK-081: no Docker needed here; the project's own commands that erase data check the address and the server first; limits in the report | `7770684` |
| 2027-01-02 | TASK-079: admins find a phone number however it is typed | `ae89f8c` |
| 2027-01-02 | TASK-078: card checkouts and slips sent together can no longer double or change a plan | `ae89f8c` |
| 2027-01-02 | TASK-077: cart total and "Sell with us" text verified and tested | `ae89f8c` |
| 2027-01-02 | TASK-075: admin searches find words in any order | `ae89f8c` |
| 2027-01-02 | TASK-074: the database driver warning comes from Prisma; recorded, no code change | `ae89f8c` |
| 2027-01-02 | TASK-073: browser test on a production build, fair time limit for database tests | `ae89f8c` |
| 2027-01-02 | TASK-006: signed-in people are sent on from the sign-in pages | `ae89f8c` |
| 2027-01-02 | TASK-072: only one bank slip can wait, even when several are sent together | `ae89f8c` |
| 2027-01-02 | TASK-005: forms keep what was typed and chosen when a save is refused | `cdb8660` |
| 2027-01-02 | Audit log: coverage, findings and test results kept in the repository | `36bb91e` |
| 2027-01-02 | TASK-004: real 404 for storefront pages that do not exist | `36bb91e` |
| 2027-01-01 | TASK-003: launch checklist matches reality (documents only) | `36bb91e` |
| 2027-01-01 | TASK-002: package security updates; Prisma stays on version 7 | `36bb91e` |
| 2027-01-01 | TASK-001: task queue, progress memory, `/idea`, `/continue`, package check, deploy workflow | `a378c90` |
| 2027-01-01 | Demo site on its own Supabase database, local only | `cd20784` |
| 2027-01-01 | Search in any word order, dates, robots and sitemap, upload limit | `051179e` |
| 2027-01-01 | Security headers, upload limits, error pages | `b799fa8` |
| 2026-12-30 | Shop suspension, shop contact, policy pages; marketplace simulation defects fixed | `172b72a` |
| 2026-12-25 | GitHub checks, password reset, phone menu, Lost & Found | `30f400b` |

Older history: Git, and [IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) for each `T-` task.
