# acyncravers.lk — Claude instructions

## Identity
Personal project: multi-vendor marketplace in Sri Lanka for EDM party and event essentials, plus party-gear rentals and event listings. Vendors apply, get admin approval, and pay a monthly subscription to sell.

## Stack
Installed: Next.js 16 (App Router, `src/`, Cache Components) + TypeScript · Tailwind v4 + shadcn/ui (base-nova, Base UI) · Vitest · PostgreSQL (local) + Prisma 7 (`prisma-client` generator, `@prisma/adapter-pg`) · Auth.js v5 beta (`next-auth@5.0.0-beta.32`, JWT sessions) + bcryptjs · Zod · Cloudinary signed uploads (no SDK; `src/lib/uploads/`) · Playwright (E2E) · PayHere · Notify.lk SMS + Resend (test mode). Planned: Vercel + Neon (docs/LAUNCH_CHECKLIST.md).
Next.js 16 differs from older versions — check `node_modules/next/dist/docs/` before using unfamiliar APIs (see AGENTS.md).

## Read order
1. This file + [PROGRESS.md](PROGRESS.md) — every task.
2. [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) — only the current task's entry.
3. [docs/PROJECT_MAP.md](docs/PROJECT_MAP.md) — only to locate code.
4. [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) — only for product decisions or the data model.
Never read `docs/archive/`.

## Commands
Package manager: npm.
| Purpose | Command |
|---|---|
| Dev | `npm run dev` (http://localhost:3000) |
| Test (all / targeted) | `npm test` / `npx vitest run <path>` |
| E2E (own dev server :3100, wipes the `acyncravers_e2e` DB) | `npm run test:e2e` |
| Lint / typecheck | `npm run lint` / `npm run typecheck` |
| Build | `npm run build` |
| DB migrate (dev) / seed / Studio | `npm run db:migrate` / `npm run db:seed` / `npm run db:studio` |
| DB reset (wipes data; Prisma asks for owner consent when run by an agent) | `npm run db:reset` |

## Conventions
- Money: LKR stored as integer cents; format only in the UI.
- Checkout creates one `Order` + one `VendorOrder` per vendor.
- Roles `CUSTOMER | VENDOR | ADMIN`; check role and ownership on the server for every vendor/admin action — never trust client input. Use `requireRole`/`requireUser` from `@/lib/auth/guards` in every protected page, server action and route handler (`src/proxy.ts` is only an optimistic redirect). Protected prefixes live in `src/lib/auth/roles.ts`.
- Session reads (`auth()`, guards) are request-time: render them inside `<Suspense>`.
- Validate all input with Zod.
- Dark-only neon theme: use tokens from `src/app/globals.css` (`primary`, `accent`, `neon-*`, glow utilities); no hard-coded colors.
- Cache Components is on: no `new Date()`/random/uncached data in prerendered components (use `"use cache"` or dynamic access).

## Restrictions
- Never commit secrets; keep them in `.env` (gitignored), document keys in `.env.example`.
- Verify PayHere webhook signatures (`md5sig`) before changing any payment/subscription state.
- Use PayHere sandbox and test SMS until the owner approves live keys.

## Git & deployment
- Default branch `main` (no commits yet; remote `origin` on GitHub). No commit / push / merge / branch switch / deploy without approval.
- Deploy target: Vercel (from T-15, owner approval required).

Workflow: plan → one task per fresh conversation → handover — `~/Harsha/Project initial docs/templates/NEW_TASK_WORKFLOW.md`.
