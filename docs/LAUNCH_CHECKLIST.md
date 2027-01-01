# acyncravers.lk — Launch checklist (Phase 1)

> Steps to take the app live on Vercel + Neon. Nothing here is done yet; each deploy needs owner approval.
> Env keys are documented in [`.env.example`](../.env.example); open work lives in [TASK.md](../TASK.md).

## 0. Before launch (owner decisions / accounts)
- [ ] Vercel plan: Hobby is for non-commercial use only — a marketplace needs **Pro** (owner).
- [ ] Accounts: Neon, Vercel, Cloudinary, PayHere (merchant, live after sandbox sign-off), Notify.lk (approved sender ID), Resend (verified sending domain), Google OAuth (optional).
- [ ] Finish the [waiting checks](KNOWN_ISSUES.md#manual-checks-waiting-for-accounts) with real keys (Cloudinary T-04/05/06/08/20/22, PayHere T-07/T-11, live notifications T-13).
- [ ] `npm run lint && npm run typecheck && npm test && npm run test:e2e && npm run build` all pass on the commit to deploy.
- [ ] Policy text final and checked by a lawyer; `SELLER_TERMS_VERSION` is no longer a draft ([POLICY_REVIEW.md](POLICY_REVIEW.md)).
- [ ] Owner approves the first commit + push to `origin/main`.

## 1. Database — Neon
- [ ] Create a Neon project, region **AWS ap-southeast-1 (Singapore)** (closest to Sri Lanka), Postgres 16+.
- [ ] Copy two connection strings: **pooled** (`…-pooler…`, for the app) and **direct** (for migrations). Both with `?sslmode=require`.
- [ ] Apply migrations with the direct URL from your machine:
  `DATABASE_URL="<direct url>" npx prisma migrate deploy`
- [ ] Seed once (admin, plans, categories): `DATABASE_URL="<direct url>" SEED_ADMIN_EMAIL=<admin email> SEED_ADMIN_PASSWORD=<strong password> npx prisma db seed` — then sign in and change nothing else by hand.
- [ ] Every later release with a new migration: run `migrate deploy` (direct URL) **before** promoting the deploy.
- [ ] Enable Neon point-in-time restore / note the retention of the chosen plan.

## 2. Vercel project
- [ ] Import the GitHub repo; framework Next.js; build `npm run build` (`postinstall` runs `prisma generate`); Node 22.
- [ ] Function region **sin1 (Singapore)**, same area as Neon.
- [ ] Environment variables (Production; Preview gets its own DB branch or stays off):

| Key | Value |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | `https://acyncravers.lk` |
| `DATABASE_URL` | Neon **pooled** URL |
| `AUTH_SECRET` | new value: `openssl rand -base64 32` (not the local one) |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | optional; redirect `https://acyncravers.lk/api/auth/callback/google` |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | Cloudinary console |
| `PLATFORM_BANK_DETAILS` | bank account vendors pay plan fees to |
| `CRON_SECRET` | `openssl rand -base64 32` (Vercel Cron sends it as the bearer token) |
| `NOTIFICATIONS_MODE` | `test` until the owner approves, then `live` |
| `NOTIFY_LK_USER_ID` / `NOTIFY_LK_API_KEY` / `NOTIFY_LK_SENDER_ID` | Notify.lk |
| `RESEND_API_KEY` / `EMAIL_FROM` | Resend, sender on the verified domain |
| `HELP_WHATSAPP` / `HELP_EMAIL` | your public help number and/or email, shown on `/help`; redeploy after a change |
| `PAYHERE_MODE` | `sandbox`. Live card checkout is also locked in code (`LIVE_CARD_PAYMENTS_APPROVED`) until T-38 |
| `PAYHERE_SANDBOX_CHECKOUT` | leave unset; `true` shows sandbox card checkout on dev/Preview only, never on Production |
| `PAYHERE_MERCHANT_ID` / `PAYHERE_MERCHANT_SECRET` | merchant secret issued **for the acyncravers.lk domain** |
| `PAYHERE_NOTIFY_URL` | leave empty (defaults to `NEXT_PUBLIC_SITE_URL/api/payhere/notify`) |
| `PAYHERE_APP_ID` / `PAYHERE_APP_SECRET` | Business App with Subscription Manager permission |

- [ ] Never set `SEED_*` or `E2E_*` keys on Vercel.
- [ ] Cron: `vercel.json` runs `/api/cron/subscriptions` daily at 18:30 UTC (00:00 Sri Lanka). Check it under Project → Settings → Cron Jobs after the first deploy and trigger it once.

## 3. Domain — acyncravers.lk
- [ ] Vercel → Project → Settings → Domains: add `acyncravers.lk` and `www.acyncravers.lk` (redirect `www` → apex).
- [ ] At the .lk registrar (LK Domain Registry or reseller) set the DNS records Vercel shows — usually `A @ 76.76.21.21` and `CNAME www cname.vercel-dns.com` — or switch the nameservers to Vercel's.
- [ ] Wait for Vercel to issue the TLS certificate; open `https://acyncravers.lk`.
- [ ] Resend: add its SPF/DKIM (and a DMARC) records for the sending domain; wait for "Verified".
- [ ] PayHere: add `acyncravers.lk` as an approved domain and use that domain's merchant secret.

## 4. Third-party callbacks
- [ ] PayHere `notify_url` reachable: `https://acyncravers.lk/api/payhere/notify` (public, signature-checked).
- [ ] PayHere Subscription Manager API (turn off auto-renew) needs whitelisted server IPs — Vercel functions have no fixed IPs (only with Vercel Secure Compute). Decide: Secure Compute, or vendors cancel through PayHere / admin by hand.
- [ ] Google OAuth: add the production redirect URI and authorized origin.

## 5. Smoke test after the first deploy (sandbox / test mode)
- [ ] Home, `/shop`, a product page and `/events` load; no errors in Vercel logs.
- [ ] Sign up, apply as a vendor with a real NIC photo upload, approve as admin.
- [ ] Bank-slip subscribe → verify → shop visible; add a product with images.
- [ ] Migrations `cod_accounting` and `commission_default_platform_coupons` applied before the new code (back up first); Preview has its own database.
- [ ] Shops told about the 5% commission; commission rate and return window checked at `/admin/finance`; `PLATFORM_BANK_DETAILS` set; every shop has a delivery fee at `/vendor/delivery`.
- [ ] Guest COD order → vendor confirms + ships → tracking shows on `/orders/<no>`; notification log lines (or real SMS/email once live).
- [ ] On Preview with `PAYHERE_SANDBOX_CHECKOUT=true`: PayHere sandbox card order and card subscription (notify reaches the domain).
- [ ] `curl -H "Authorization: Bearer $CRON_SECRET" https://acyncravers.lk/api/cron/subscriptions` → 200.

## 6. Go live
- [ ] Not for the COD launch: after T-38 ([PAYHERE_MARKETPLACE_QUESTIONS.md](PAYHERE_MARKETPLACE_QUESTIONS.md) section 5), owner approves live PayHere keys → `PAYHERE_MODE=live` + live merchant ID/secret; one real low-value payment, then refund it in PayHere.
- [ ] Owner approves live notifications → `NOTIFICATIONS_MODE=live`; send one order to your own phone/email.
- [ ] Remove or replace any test data (test vendors/orders) in the production DB.
