# acyncravers.lk — Launch checklist (Phase 1)

> Steps to take the app live on Vercel + Neon. Each deploy needs owner approval.
> **State on 2027-01-01:** an early version (`e6cc496`, 21 December 2026, whose code has 12 of the 21 migrations; the database itself was not checked) runs at https://acyncravers-lk.vercel.app. It is a trial, not the launch. The next release is TASK-016.
> Ticks were checked that day with read-only lookups (Vercel, DNS, the public site) or come from the document named. Unticked means open **or not proven**.
> Env keys are documented in [`.env.example`](../.env.example); open work lives in [TASK.md](../TASK.md).

## 0. Before launch (owner decisions / accounts)
- [ ] Vercel plan: Hobby is for non-commercial use only — a marketplace needs **Pro** (owner). TASK-012
- [x] Accounts: Neon, Vercel.
- [ ] Accounts: Cloudinary, PayHere (merchant, live after sandbox sign-off), Notify.lk (approved sender ID), Resend (verified sending domain), Google OAuth (optional).
- [ ] Finish the [waiting checks](KNOWN_ISSUES.md#manual-checks-waiting-for-accounts) with real keys (Cloudinary T-04/05/06/08/20/22, PayHere T-07/T-11, live notifications T-13). TASK-009, TASK-010, TASK-026
- [ ] `npm run lint && npm run typecheck && npm test && npm run test:e2e && npm run build` all pass on the commit to deploy. Repeat for each release; CI runs the same checks.
- [ ] Policy text final and checked by a lawyer; `SELLER_TERMS_VERSION` is no longer a draft ([POLICY_REVIEW.md](POLICY_REVIEW.md)).
- [x] First commit and push to `origin/main`.

## 1. Database — Neon
- [x] Create a Neon project, region **AWS ap-southeast-1 (Singapore)** (closest to Sri Lanka). Source: [DATABASE_RELEASE_PLAN.md](DATABASE_RELEASE_PLAN.md).
- [ ] Confirm it runs Postgres 16 or newer (Neon console).
- [x] Two connection strings, both set in Vercel for Production (`DATABASE_URL`, `DATABASE_URL_UNPOOLED`). Not checked: that `DATABASE_URL` is the pooled one.
  Names: **pooled** (`…-pooler…`, for the app) and **direct** (for migrations). Both with `?sslmode=require`.
- [ ] Apply the migrations of the next release, nine expected. Only in the order of [DATABASE_RELEASE_PLAN.md](DATABASE_RELEASE_PLAN.md), with a backup first.
- [x] Seed once (admin, plans, categories); recorded in the December notes. For a new database: `DATABASE_URL="<direct url>" SEED_ADMIN_EMAIL=<admin email> SEED_ADMIN_PASSWORD=<strong password> npx prisma db seed` — then sign in and change nothing else by hand.
- [ ] Every later release with a new migration: run `migrate deploy` (direct URL) **before** promoting the deploy. Repeat for each release.
- [ ] Enable Neon point-in-time restore / note the retention of the chosen plan. Free plan: at most 6 hours. TASK-012

## 2. Vercel project
- [x] Vercel project exists; framework Next.js; builds succeed. It is not connected to GitHub, so a push does not deploy ([CI_CD.md](CI_CD.md)).
- [ ] Node 22 seen on a Vercel build. The project setting still says 26; `engines` in `package.json` overrides it from the next deploy.
- [x] Function region **sin1 (Singapore)**, same area as Neon. Set in `vercel.json`, and the live site answers from it.
- [x] Preview asks for a Vercel login.
- [ ] Preview has its own database. None is set now. TASK-008
- [ ] Environment variables for Production. "Set" means the name exists; values were not read:

| Key | Value | Production |
|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://acyncravers.lk` | Set; change it to the domain (TASK-012) |
| `DATABASE_URL` | Neon **pooled** URL | Set |
| `AUTH_SECRET` | new value: `openssl rand -base64 32` (not the local one) | Set |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | optional; redirect `https://acyncravers.lk/api/auth/callback/google` | Missing (optional) |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | Cloudinary console | **Missing** (TASK-009) |
| `PLATFORM_BANK_DETAILS` | bank account vendors pay plan fees to | **Missing** (TASK-011) |
| `CRON_SECRET` | `openssl rand -base64 32` (Vercel Cron sends it as the bearer token) | Set |
| `NOTIFICATIONS_MODE` | `test` until the owner approves, then `live` | Set |
| `NOTIFY_LK_USER_ID` / `NOTIFY_LK_API_KEY` / `NOTIFY_LK_SENDER_ID` | Notify.lk | **Missing** (TASK-010) |
| `RESEND_API_KEY` / `EMAIL_FROM` | Resend, sender on the verified domain | **Missing** (TASK-010) |
| `HELP_WHATSAPP` / `HELP_EMAIL` | your public help number and/or email, shown on `/help`; redeploy after a change | **Missing** (TASK-010) |
| `PAYHERE_MODE` | `sandbox`. Live card checkout is also locked in code (`LIVE_CARD_PAYMENTS_APPROVED`) until T-38 | Set |
| `PAYHERE_SANDBOX_CHECKOUT` | leave unset; `true` shows sandbox card checkout on dev/Preview only, never on Production | Not set, as it should be |
| `PAYHERE_MERCHANT_ID` / `PAYHERE_MERCHANT_SECRET` | merchant secret issued **for the acyncravers.lk domain** | Missing (not needed for cash on delivery) |
| `PAYHERE_NOTIFY_URL` | leave empty (defaults to `NEXT_PUBLIC_SITE_URL/api/payhere/notify`) | Not set, as it should be |
| `PAYHERE_APP_ID` / `PAYHERE_APP_SECRET` | Business App with Subscription Manager permission | Missing (not needed for cash on delivery) |

- [x] No `SEED_*` or `E2E_*` keys on Vercel. Never add them.
- [x] Cron: `vercel.json` runs `/api/cron/subscriptions` daily at 18:30 UTC (00:00 Sri Lanka), and the address refuses callers without the secret.
- [ ] Cron: one real run confirmed. Check it under Project → Settings → Cron Jobs after the first deploy and trigger it once.

## 3. Domain — acyncravers.lk
The name does not exist in DNS, and is not added in Vercel. TASK-012

- [ ] Register `acyncravers.lk`, or confirm that it is registered.
- [ ] Vercel → Project → Settings → Domains: add `acyncravers.lk` and `www.acyncravers.lk` (redirect `www` → apex).
- [ ] At the .lk registrar (LK Domain Registry or reseller) set the DNS records Vercel shows — usually `A @ 76.76.21.21` and `CNAME www cname.vercel-dns.com` — or switch the nameservers to Vercel's.
- [ ] Wait for Vercel to issue the TLS certificate; open `https://acyncravers.lk`.
- [ ] Resend: add its SPF/DKIM (and a DMARC) records for the sending domain; wait for "Verified".
- [ ] PayHere: add `acyncravers.lk` as an approved domain and use that domain's merchant secret.

## 4. Third-party callbacks
- [ ] PayHere `notify_url` reachable: `https://acyncravers.lk/api/payhere/notify` (public, signature-checked).
- [ ] PayHere Subscription Manager API (turn off auto-renew) needs whitelisted server IPs — Vercel functions have no fixed IPs (only with Vercel Secure Compute). Decide: Secure Compute, or vendors cancel through PayHere / admin by hand.
- [ ] Google OAuth: add the production redirect URI and authorized origin.

## 5. Smoke test after each deploy (sandbox / test mode)
All open: these are for the next release. Use the address that is live at the time.

- [ ] Home, `/shop`, a product page and `/events` load; no errors in Vercel logs.
- [ ] Sign up, apply as a vendor with a real NIC photo upload, approve as admin.
- [ ] Bank-slip subscribe → verify → shop visible; add a product with images.
- [ ] All waiting migrations applied before the new code (section 1).
- [ ] Shops told about the 5% commission; commission rate and return window checked at `/admin/finance`; `PLATFORM_BANK_DETAILS` set; every shop has a delivery fee at `/vendor/delivery`.
- [ ] Guest COD order → vendor confirms + ships → tracking shows on `/orders/<no>`; notification log lines (or real SMS/email once live).
- [ ] On Preview with `PAYHERE_SANDBOX_CHECKOUT=true`: PayHere sandbox card order and card subscription (notify reaches the domain).
- [ ] `curl -H "Authorization: Bearer $CRON_SECRET" https://acyncravers.lk/api/cron/subscriptions` → 200.

## 6. Go live
- [ ] Not for the COD launch: after T-38 ([PAYHERE_MARKETPLACE_QUESTIONS.md](PAYHERE_MARKETPLACE_QUESTIONS.md) section 5), owner approves live PayHere keys → `PAYHERE_MODE=live` + live merchant ID/secret; one real low-value payment, then refund it in PayHere.
- [ ] Owner approves live notifications → `NOTIFICATIONS_MODE=live`; send one order to your own phone/email.
- [ ] Remove or replace any test data (test vendors/orders) in the production DB.
