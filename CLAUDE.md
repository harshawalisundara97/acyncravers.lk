# acyncravers.lk — Claude instructions

## Identity
Personal project: multi-vendor marketplace in Sri Lanka for EDM party and event essentials, plus party-gear rentals and event listings. Vendors apply, get admin approval, and pay a monthly subscription to sell.

## Stack
Installed: Next.js 16 (App Router, `src/`, Cache Components) + TypeScript · Tailwind v4 + shadcn/ui (base-nova, Base UI) · Vitest · PostgreSQL (local) + Prisma 7 (`prisma-client` generator, `@prisma/adapter-pg`) · Auth.js v5 beta (`next-auth@5.0.0-beta.32`, JWT sessions) + bcryptjs · Zod · Cloudinary signed uploads (no SDK; `src/lib/uploads/`) · Playwright (E2E) · PayHere · Notify.lk SMS + Resend (test mode). Hosting: Vercel + Neon.
Next.js 16 differs from older versions — check `node_modules/next/dist/docs/` before using unfamiliar APIs (see AGENTS.md).

## Read order
1. This file, [PROGRESS.md](PROGRESS.md) (where work stopped) and [TASK.md](TASK.md) (the queue): every session. In [AUDIT_LOG.md](AUDIT_LOG.md), section 1 (what is already checked) before any audit, review or test round.
2. Only when the task needs it: [docs/PROJECT_MAP.md](docs/PROJECT_MAP.md) to find code · [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md) for limits of the area you change · [docs/DECISIONS.md](docs/DECISIONS.md) for why things are as they are · [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) for product rules and the data model · [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) for the history of `T-` tasks.

Never read `docs/archive/`.

## Commands
Package manager: npm.
| Purpose | Command |
|---|---|
| Dev | `npm run dev` (http://localhost:3000) |
| Test (all / targeted) | `npm test` / `npx vitest run <path>` |
| DB tests (real Postgres, wipes the local `acyncravers_test` DB) | `npm run test:db` |
| E2E (builds the site, runs it on :3100, wipes the `acyncravers_e2e` DB) | `npm run test:e2e` |
| Lint / typecheck | `npm run lint` / `npm run typecheck` |
| Build | `npm run build` |
| DB migrate (dev) / seed / Studio | `npm run db:migrate` / `npm run db:seed` / `npm run db:studio` |
| DB reset (wipes data; Prisma asks for owner consent when run by an agent) | `npm run db:reset` |

## Conventions
- Money: LKR stored as integer cents; format only in the UI.
- Shop money (commission, COD cash, payouts, refunds) changes only through `src/lib/finance/` and `src/lib/returns/`; the ledger is append-only. Never assume the platform holds COD cash.
- Checkout creates one `Order` + one `VendorOrder` per vendor.
- Roles `CUSTOMER | VENDOR | ADMIN`; check role and ownership on the server for every vendor/admin action — never trust client input. Use `requireRole`/`requireUser` from `@/lib/auth/guards` in every protected page, server action and route handler (`src/proxy.ts` is only an optimistic redirect). Protected prefixes live in `src/lib/auth/roles.ts`.
- Session reads (`auth()`, guards) are request-time: render them inside `<Suspense>`.
- Validate all input with Zod.
- Dark-only neon theme: use tokens from `src/app/globals.css` (`primary`, `accent`, `neon-*`, glow utilities); no hard-coded colors.
- Cache Components is on: no `new Date()`/random/uncached data in prerendered components (use `"use cache"` or dynamic access).

## Restrictions
- No Docker on this computer. A command that can erase a database must check its target with `src/lib/local-database.mjs` and `src/lib/local-server.mjs` (the demo: `src/lib/demo-reset.ts`). Never run Prisma with another `--config` file: it skips these checks.
- Never commit secrets; keep them in `.env` (gitignored), document keys in `.env.example`.
- Verify PayHere webhook signatures (`md5sig`) before changing any payment/subscription state.
- Live card checkout stays locked (`LIVE_CARD_PAYMENTS_APPROVED`) until PayHere confirms a marketplace model (docs/PAYHERE_MARKETPLACE_QUESTIONS.md).
- No new dependency, API change or schema change without a clear need; migrations must be additive and safe for existing rows.
- Use PayHere sandbox and test SMS until the owner approves live keys.

## Work loop
The repository is the only memory: a new session on another account must be able to carry on from it alone.

1. Take the next task by the rules in TASK.md. One task at a time, in order.
2. Mark it IN_PROGRESS in TASK.md and write its ID, goal and steps in PROGRESS.md.
3. Build it, including improvements it needs. Queue anything independent in TASK.md at once, without asking; don't start it. Never build a BACKLOG idea.
4. Run the checks below. Never say a check passed without running it.
5. Review the diff. Update TASK.md, PROGRESS.md, AUDIT_LOG.md (test results, findings, area state) and any document the change made wrong.
6. Mark it DONE only if its "Done when" is met. Then give a checkpoint and go on to the next eligible task, until the owner says stop, the work is blocked, or a decision is needed.

**Checks before DONE:** lint, typecheck and `npm test` always · `npm run test:db` if queries, actions or the schema changed · `npm run build` if anything in `src/` or the config changed · `npm run test:e2e` if sign-up, shop, cart, checkout or order pages changed · a look at 360 px and desktop for UI. New behaviour and fixed bugs get a test next to the code (`*.test.ts(x)`), or in `tests/db/` when it needs real PostgreSQL. On the owner's 8 GB computer, don't run build and browser test together.

Read a check's own result and exit code, not those of a command run after it. If a check fails, find the cause before repeating it; a pass on the second try does not explain the first failure.

**Checkpoint** (after each task, and when a good stopping point is reached): suggested commit message, files changed, task status, check results, whether it is safe to commit, remaining risks.

**Update PROGRESS.md** when a task changes status, a milestone is done, a blocker or decision appears, or a check result changes. Near the context limit: start nothing new, finish the current safe step, then record done, unfinished, changed files, check results and the exact next action. Leave nothing important only in the conversation.

## Audits and issues
Nothing is audited or tested twice without a reason, and no finding is lost. The record is [AUDIT_LOG.md](AUDIT_LOG.md).

- **Before an audit or review:** read its coverage table and findings, then `git log` and `git diff --stat <last audited commit>..` plus uncommitted changes. Look only at what changed and what it touches (callers, shared rules, database, settings). Skip areas that passed and have not changed.
- **Check again, and write why,** after: a security problem or critical fix; changes to sign-in, permissions, schema, packages, an API or deployment settings; a live incident, failed test or regression; a large redesign.
- **Every problem found, in any activity,** goes into TASK.md by the rules there and into AUDIT_LOG.md, each naming the other. Low priority is no reason to leave it out. If it makes the current task wrong or unsafe, fix it within that task.
- **Suspicion is not a finding.** Write what was seen, and say if it was not reproduced.
- **Tests:** use targeted tests while building, and the full checks of the work loop before DONE, a release or a deploy. An old pass counts only while the code, packages and environment it covers are unchanged. Record failures too.
- **Closing:** repeat the original case, record the result, then mark it DONE. A fix without proof stays UNVERIFIED. Never delete an old finding; change its state.
- **Never call an area audited** beyond the scope that was inspected.
- Keep entries short and link to reports. Security details stay out of the repository (it is public): a neutral title, and ask the owner where to keep the rest.

## Commands for the owner
- `/idea <text>` queues an idea without building it.
- `/continue` resumes from the repository. In a terminal Claude Code keeps `/continue` for its own `/resume`, so use `/continue-work` there; it does the same.

## Git & deployment
- **`main` only.** Never create or switch branches, use worktrees, or open pull requests. If you are not on `main`, or GitHub refuses a push to it, stop and explain.
- Ask before every commit, push and deploy; a yes to one is not a yes to another. Stage files by name.
- Never discard, reset, stash, clean or overwrite changes you did not make. Never rewrite history.
- The repository is public. Never commit `*.local.md`, `docs/product-research/`, customer data or details of open security weaknesses.
- CI runs on every push to `main` that changes more than documents. Deploys are manual and need approval, and migrations go first: [docs/CI_CD.md](docs/CI_CD.md). Hosting: Vercel + Neon. Never run anything against a hosted database without approval.

## Documents
One fact in one place: link, don't copy. Queue → TASK.md · state → PROGRESS.md · decisions → docs/DECISIONS.md · limits → docs/KNOWN_ISSUES.md · audits, findings and test results → AUDIT_LOG.md · where code lives → docs/PROJECT_MAP.md (only when the structure changes). Keep PROGRESS.md short; drop old detail, Git has it.
