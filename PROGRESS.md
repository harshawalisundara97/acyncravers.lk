# Progress

> Where the work stands now. The queue is [TASK.md](TASK.md); the rules are in [CLAUDE.md](CLAUDE.md).
> **Last updated:** 2027-01-02 · **Based on:** `36bb91e` on `main`

## Resume here

**CURRENT TASK:** none in progress. TASK-005 (forms keep their input) is finished.

**NEXT ACTION**
1. Run `git status -sb`. TASK-005 is committed on this computer. The owner keeps the commits on this computer: do not push unless asked to.
2. Start TASK-072 (two bank slips sent at the same moment).

**Blocked on the owner:** see the BLOCKED part of [TASK.md](TASK.md). The first three are TASK-007 (owner item P0-1), TASK-008 (Preview database) and the slow outside items: domain, business registration, lawyer, Cloudinary, Notify.lk and Resend accounts.

## Project state

- **Not ready for Production.** The code is in good shape; accounts, a hosted rehearsal, the domain and legal text are missing. Full picture: [remediation report](docs/testing/PRODUCTION_REMEDIATION_REPORT.md).
- Every planned feature for the cash-on-delivery launch is built and on `main`. The live site on Vercel still runs an older version (`e6cc496`, 21 December 2026).
- Built but never tried with the real service: uploads, SMS, email, PayHere. Checks to run: [KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md#manual-checks-waiting-for-accounts).
- Production is expected to need nine migrations before the next deploy: [DATABASE_RELEASE_PLAN.md](docs/DATABASE_RELEASE_PLAN.md).
- The owner's local `acyncravers` database was four migrations behind when last checked: run `npx prisma migrate deploy` before using the app locally.

## Last verified checkpoint

2027-01-02, `36bb91e` plus TASK-005: every check run passes. Results, failures and what was not covered: [AUDIT_LOG.md](AUDIT_LOG.md#4-test-results).

Run the browser and database tests alone: on a busy computer they can pass their time limits (TASK-073). The browser test takes 5 to 10 minutes.

Not verified: the workflows on GitHub since they changed (they run only after a push), and the deploy workflow as a whole (needs the setup in [CI_CD.md](docs/CI_CD.md)).

## Milestones

| Date | What | Commit |
|---|---|---|
| 2027-01-02 | TASK-005: forms keep what was typed and chosen when a save is refused | this commit |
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
