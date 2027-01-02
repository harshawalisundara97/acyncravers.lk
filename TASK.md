# Task queue

The only list of work for this project. Rules first, then the queue in order. State of the current task: [PROGRESS.md](PROGRESS.md).

## Rules

**Statuses:** `READY` approved and can start · `IN_PROGRESS` being built, one at most · `BLOCKED` approved but waiting, with the reason · `BACKLOG` an idea the owner has **not** approved · `DONE` verified.

**Priorities:** P0 before any Production release · P1 before real customers · P2 before public launch · P3 later.

**Next task:** the IN_PROGRESS one. If there is none, the first READY task in the highest priority whose dependencies are DONE. Never start BLOCKED or BACKLOG tasks. Work on one at a time, and give a reason for any skip.

**Moving between statuses**
- BACKLOG → READY only when the owner says so. An idea sent with `/idea` counts as approved.
- BLOCKED → READY when what it waits for is there.
- IN_PROGRESS → BLOCKED if it gets stuck: write the reason here and in PROGRESS.md, then take the next eligible task.
- IN_PROGRESS → DONE only after its checks pass. Move it to the Done table with the date.

**Scope:** improvements a task needs belong to that task. Anything independent becomes a new task, and is not started.

**Problems found while working** are queued here at once, without asking the owner; recording is not starting. First look for the same root cause in this file and in [AUDIT_LOG.md](AUDIT_LOG.md): update that task instead of adding a second one. Confirmed problem → READY, or BLOCKED if it waits for the owner. Not confirmed → READY (investigation), with the evidence. A new feature or a change of design → BACKLOG. Fields: title, what, evidence or steps, files, expected / actual, severity, priority, audit ID, dependencies, "Done when".

**Severity** is the harm done, priority is when to fix it: CRITICAL → P0 · HIGH → P0 or P1 · MEDIUM → P1 or P2 · LOW → P2 or P3.

**IDs:** highest `TASK-` number in this file plus one; never reused. "Was" is the older ID (`T-`, `O-`, `MP-`, `P0-1`, `DEF-`) used in commits and reports.

**Public repository:** no secrets, no customer data, and no details of open security weaknesses.

## Queue: READY

### TASK-005 — Keep what people chose when a form is refused
- **Status:** READY · **Priority:** P2 · **Depends on:** — · **Was:** defect 6 (other forms)
- **What:** React resets a form after a server action, so a drop-down can show its first option while another value was chosen. Fixed in checkout, product, event and Lost & Found forms. Still on the old pattern, not yet reproduced: rental (`src/components/rentals/rental-form.tsx`), coupon and admin category forms. Check the review, booking request, plan and bank slip forms too.
- **Why:** A shop could publish, or price a coupon, differently from what it sees.
- **Done when:** each form is tested with a refused save and keeps every field and drop-down; a test covers each form that needed a fix.

### TASK-072 — Stop two bank slips being sent at the same moment
- **Status:** READY · **Severity:** LOW · **Priority:** P2 · **Depends on:** — · **Audit:** AUD-009
- **What:** `submitBankSlip` (`src/lib/subscriptions/actions.ts`) counts waiting slips before its transaction, so two requests sent together can both pass the check.
- **Evidence:** seen by reading the code; not reproduced yet. Reproduce it first with a parallel test in `tests/db/`.
- **Expected / actual:** one slip waits for approval at a time / two can wait, and approving both adds two paid months.
- **Why:** An admin could credit one bank transfer twice.
- **Done when:** of parallel submissions exactly one is saved, and a database test proves it.

### TASK-006 — Send signed-in people away from the sign-in pages
- **Status:** READY · **Priority:** P3 · **Depends on:** — · **Was:** T-34 (rest), DEF-017
- **What:** `/sign-in` and `/sign-up` never check the session. Inside `<Suspense>`, send a signed-in person to the safe callback address, or to their own area by role.
- **Why:** Seeing a sign-in form while signed in is confusing.
- **Done when:** signed-in customer, shop and admin are redirected; signed-out people see the form; unsafe callback addresses are ignored; tests cover it.

### TASK-073 — Make the tests hold up on a busy computer
- **Status:** READY · **Severity:** LOW · **Priority:** P3 · **Depends on:** — · **Audit:** AUD-008
- **What:** Two suites fail on time limits, not on faults. Browser test: the development server paused 25 s to compact its cache and sign-out passed the 60 s limit. `tests/db/password-reset.test.ts`: password hashing passed the 5 s limit while other suites ran.
- **Expected / actual:** a failure means a fault / both passed when repeated alone.
- **Options to check:** run the browser test on a production build (it took 29 seconds that way on 2027-01-01), and a longer limit for the hashing tests.
- **Done when:** both suites pass three times in a row on the owner's computer, with no check removed or weakened.

### TASK-074 — Find the source of the database driver warning
- **Status:** READY (investigation) · **Severity:** LOW · **Priority:** P3 · **Depends on:** — · **Audit:** AUD-009
- **What:** The browser test's server log shows `Calling client.query() when the client is already executing a query is deprecated and will be removed in pg@9.0`.
- **Evidence:** seen on 2027-01-02. Suspect, not confirmed: parallel queries inside one transaction, as in `src/lib/products/actions.ts`.
- **Expected / actual:** no warning / one warning; nothing fails today with pg 8.
- **Done when:** the source is known, and either fixed or recorded as belonging to a package.

### TASK-075 — Let admin searches match words in any order
- **Status:** READY · **Severity:** LOW · **Priority:** P3 · **Depends on:** — · **Audit:** AUD-009
- **What:** Admin lists such as products, rentals and Lost & Found match the whole text as one phrase. The shop's own search was fixed with `src/lib/search.ts`; use it here too.
- **Expected / actual:** "stick neon" finds "Neon Glow Stick" / nothing is found.
- **Done when:** every admin list with a search box finds words in any order, with a test.

### TASK-077 — Verify the cart total and the "Sell with us" text
- **Status:** READY · **Severity:** LOW · **Priority:** P3 · **Depends on:** — · **Audit:** AUD-001 (DEF-019, DEF-021), AUD-004
- **What:** Both were fixed on 2027-01-01 but checked only by types and build. Files: the cart summary and `/become-a-vendor`.
- **Expected:** a cart with a problem item asks to fix it instead of showing LKR 0.00; a shop with a plan is not told to choose one.
- **Done when:** both are seen working in a browser and covered by a test; fix what is not.

## Waiting: BLOCKED

### TASK-007 — Owner item P0-1
- **Status:** BLOCKED (owner) · **Priority:** P0 · **Depends on:** — · **Was:** P0-1
- **What:** Described only in `docs/testing/PRODUCTION_SECURITY_FINDINGS.local.md` on the owner's computer, because this repository is public.
- **Why:** First on the release list.
- **Done when:** the owner confirms it is done. Write no details here.

### TASK-008 — Create the Preview database and rehearse the release
- **Status:** BLOCKED (owner: approval and Neon/Vercel access) · **Priority:** P0 · **Depends on:** — · **Was:** O-1, P0-4
- **What:** Follow the Preview checklist in [DATABASE_RELEASE_PLAN.md](docs/DATABASE_RELEASE_PLAN.md). Vercel login protection for Preview is already on. Give Preview its own site address and secrets (O-1 in [QA_FIX_PLAN.md](docs/QA_FIX_PLAN.md)).
- **Why:** Nothing has been rehearsed on a hosted database yet.
- **Done when:** every Preview box in the release plan is ticked; a Preview order does not appear in Production.

### TASK-016 — Release to Production
- **Status:** BLOCKED (owner approval for each step) · **Priority:** P0 · **Depends on:** TASK-007, TASK-008 · **Was:** P0-2, P0-3, P0-5, P0-6, O-3
- **What:** Back up, restore once as a test, apply the nine waiting migrations, deploy, smoke test, and remove test data (section 6 of [LAUNCH_CHECKLIST.md](docs/LAUNCH_CHECKLIST.md)). Follow the Production checklist in [DATABASE_RELEASE_PLAN.md](docs/DATABASE_RELEASE_PLAN.md); deploy steps are in [CI_CD.md](docs/CI_CD.md).
- **Why:** The live site runs an old version.
- **Done when:** every Production box is ticked, the smoke test passes, and Vercel built with Node 22.

### TASK-009 — Connect Cloudinary and test real uploads
- **Status:** BLOCKED (owner: account and keys) · **Priority:** P1 · **Depends on:** TASK-008 · **Was:** O-2, P1-1, T-04, T-05, T-06, T-08, T-20, T-22, T-33, T-39
- **What:** Add `CLOUDINARY_*` locally and in Vercel, then run the upload checks listed in [KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md).
- **Why:** Shops cannot apply or show photos without it.
- **Done when:** every upload check there passes with a real file, including the size limit and the removal of GPS data.

### TASK-010 — Connect SMS, email and the help contact
- **Status:** BLOCKED (owner: Notify.lk, Resend, contact details) · **Priority:** P1 · **Depends on:** TASK-012 (email sender needs the domain) · **Was:** O-2, P1-3, T-13, T-27, MP-02
- **What:** Set `NOTIFY_LK_*`, `RESEND_API_KEY`, `EMAIL_FROM`, `HELP_WHATSAPP` and/or `HELP_EMAIL`; switch `NOTIFICATIONS_MODE=live` only with approval.
- **Why:** Order messages and password reset do nothing without it.
- **Done when:** one order SMS, one order email and one password reset reach the owner's own phone and inbox; `/help` shows the contact.

### TASK-011 — Add the bank details shops pay to
- **Status:** BLOCKED (owner: business account) · **Priority:** P1 · **Depends on:** TASK-013 (business registration) · **Was:** O-2, P1-2
- **What:** Set `PLATFORM_BANK_DETAILS` in Vercel, in the format shown in `.env.example`.
- **Why:** Shops cannot pay for a plan without it.
- **Done when:** `/vendor/subscription` shows the details on Preview, then on Production.

### TASK-012 — Register the domain and choose paid hosting
- **Status:** BLOCKED (owner: purchase) · **Priority:** P1 · **Depends on:** — · **Was:** P1-4, P1-5
- **What:** Register `acyncravers.lk`, connect it and its email records, and move Vercel (and probably Neon) to paid plans. Steps: [LAUNCH_CHECKLIST.md](docs/LAUNCH_CHECKLIST.md) sections 0 and 3.
- **Why:** The free Vercel plan does not allow commercial use, and the domain is not registered.
- **Done when:** the site opens on the domain with HTTPS; `NEXT_PUBLIC_SITE_URL` is changed.

### TASK-013 — Make the policies final
- **Status:** BLOCKED (owner: business registration, lawyer) · **Priority:** P1 · **Depends on:** — · **Was:** P1-6, MP-01
- **What:** Follow [POLICY_REVIEW.md](docs/POLICY_REVIEW.md); then update the text and `SELLER_TERMS_VERSION`.
- **Why:** The published text is a draft without legal approval.
- **Done when:** a lawyer has approved the text, the business details are filled in, and shops are asked to accept the final version.

### TASK-014 — Confirm the money rules
- **Status:** BLOCKED (owner decision) · **Priority:** P1 · **Depends on:** — · **Was:** P1-10
- **What:** Confirm plan prices, 5% commission, 7-day returns and settlement dates; ask an accountant about tax.
- **Why:** These go into the policies and into what shops agree to.
- **Done when:** the answers are in [DECISIONS.md](docs/DECISIONS.md) and match the settings at `/admin/finance` and `/admin/plans`.

### TASK-015 — Security and operations items P1-7, P1-8, P1-9, P2-2, P2-8
- **Status:** BLOCKED (owner: details are in the local file) · **Priority:** P1 · **Depends on:** — · **Was:** same IDs
- **What:** Described only in the local findings file (see TASK-007). When the owner shares it, split this into READY tasks with neutral titles.
- **Why:** Needed before real sellers and customers.
- **Done when:** each item is its own task, or the owner has closed it.

### TASK-017 — Final acceptance test on Preview
- **Status:** BLOCKED · **Priority:** P1 · **Depends on:** TASK-008, TASK-009, TASK-010, TASK-011 · **Was:** O-5, P1-11
- **What:** The full seller and customer journey with real services on real phones, plus the blocked audit checks listed under O-5 in [QA_FIX_PLAN.md](docs/QA_FIX_PLAN.md).
- **Why:** Photos, email and SMS have only been simulated.
- **Done when:** all listed checks pass; new defects are queued as tasks.

### TASK-018 — Protect main and set up deploy secrets on GitHub
- **Status:** BLOCKED (owner: GitHub settings) · **Priority:** P2 · **Depends on:** — · **Was:** O-4
- **What:** In a ruleset for `main`, block force pushes and deletion only. Do **not** require pull requests or status checks: both would block direct pushes. Then add the `production` environment from [CI_CD.md](docs/CI_CD.md).
- **Why:** Protects history, and enables deploys from GitHub.
- **Done when:** a normal push to `main` works; force push is blocked; the deploy workflow passes its checks.

### TASK-019 — Enforce the content security policy
- **Status:** BLOCKED · **Priority:** P2 · **Depends on:** TASK-009 · **Was:** T-24 (rest)
- **What:** The full policy only reports today. Enforce it after a real Cloudinary upload shows no reports; PayHere follows with TASK-026.
- **Why:** Limits the damage of an injected script.
- **Done when:** the policy is enforced, and sign-in, upload, checkout and admin document pages work with no blocked items.

### TASK-020 — Email verification
- **Status:** BLOCKED (owner decision D3) · **Priority:** P2 · **Depends on:** TASK-010 · **Was:** T-28, DEF-006
- **What:** Decide: verify only before shop applications and reviews (recommended), or before any sign-in. Plan: T-28 in [QA_FIX_PLAN.md](docs/QA_FIX_PLAN.md).
- **Why:** Anyone can register someone else's address.
- **Done when:** the acceptance criteria of T-28 are met.

### TASK-021 — Keep bookings and reviews when an account is deleted
- **Status:** BLOCKED (owner decision D5) · **Priority:** P2 · **Depends on:** — · **Was:** T-32, P2-7, DEF-012
- **What:** Decide: refuse the deletion (recommended), or keep a copy of the details. Needs a migration. Plan: T-32 in [QA_FIX_PLAN.md](docs/QA_FIX_PLAN.md).
- **Why:** Deleting a person or shop now deletes their bookings and reviews.
- **Done when:** the acceptance criteria of T-32 are met.

### TASK-022 — Host the home page pictures ourselves and stop the layout jump
- **Status:** BLOCKED (owner decision D6) · **Priority:** P2 · **Depends on:** — · **Was:** T-30, P2-4, DEF-010, DEF-014
- **What:** Decide: keep the files in the project (recommended) or on Cloudinary; check the licence first. Plan: T-30 in [QA_FIX_PLAN.md](docs/QA_FIX_PLAN.md).
- **Why:** The home page depends on another company's server and moves while loading.
- **Done when:** the acceptance criteria of T-30 are met.

### TASK-023 — Load test, Safari and Firefox
- **Status:** BLOCKED · **Priority:** P2 · **Depends on:** TASK-008 · **Was:** P2-5, P2-6
- **What:** Test browsing and checkout under load on Preview only, and the main journeys in Safari and Firefox.
- **Why:** Only Chromium on one computer has been tested.
- **Done when:** results are recorded and defects queued.

### TASK-024 — Name who checks late orders and unpaid commission
- **Status:** BLOCKED (owner decision) · **Priority:** P2 · **Depends on:** — · **Was:** P2-9
- **What:** Decide who checks, how often, and what happens next. Queue a task if the site should help.
- **Why:** It is done by hand today.
- **Done when:** the answer is in [DECISIONS.md](docs/DECISIONS.md).

### TASK-025 — Import the demo shops
- **Status:** BLOCKED (owner approval) · **Priority:** P3 · **Depends on:** TASK-009, TASK-016 · **Was:** demo shops report
- **What:** Three demo shops with 30 products are prepared: [report](docs/DEMO_SHOPS_AND_PRODUCTS_REPORT.md).
- **Why:** Gives visitors something to browse.
- **Done when:** the dry run is approved, the import is done, and demo items cannot be bought.

### TASK-026 — Test card payments in the PayHere sandbox
- **Status:** BLOCKED (owner: sandbox keys) · **Priority:** P3 · **Depends on:** TASK-008 · **Was:** T-07, T-11, T-21
- **What:** Run the three PayHere checks listed in [KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md). Live cards stay locked.
- **Why:** Built, but never tried with PayHere.
- **Done when:** all three checks pass on Preview.

### TASK-027 — PayHere marketplace payments
- **Status:** BLOCKED (PayHere's written answers) · **Priority:** P3 · **Depends on:** TASK-026 · **Was:** T-38
- **What:** Send the [questions](docs/PAYHERE_MARKETPLACE_QUESTIONS.md), then plan. Split before starting (size L).
- **Why:** Card payments for several shops need a model PayHere accepts.
- **Done when:** see T-38 in [IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md).

### TASK-028 — Prepare the 100-product catalogue
- **Status:** BLOCKED (owner: photo rights, prices, suppliers) · **Priority:** P3 · **Depends on:** TASK-025 · **Was:** P3
- **What:** 100 draft products in 10 demo shops exist only in a local database. Photo rights, final prices and delivery to Sri Lanka are open for all of them: section 6 of the [remediation report](docs/testing/PRODUCTION_REMEDIATION_REPORT.md). The research folder is on the owner's computer and stays out of Git until the owner decides.
- **Why:** A fuller shop at launch.
- **Done when:** every published product has permitted photos, a confirmed price and a confirmed supplier.

## Ideas: BACKLOG (not approved)

From the [marketplace benchmark](docs/MARKETPLACE_BENCHMARK_REPORT.md), in suggested order. The link in the last column holds the reason, technical notes and acceptance criteria. Priorities here are the benchmark's: P1 first growth stage, P2 later, P3 optional or unsuitable. Shared rules and tests: [roadmap](docs/MARKETPLACE_FEATURE_ROADMAP.md). Split size L and XL before starting.

| ID | Title | What | Priority | Size | Depends on | Details |
|---|---|---|---|---|---|---|
| TASK-029 | Missing order messages | Messages when a shop confirms and when it is delivered, with return and review links. Reminder to shops that haven't confirmed. | P1 | S | TASK-010 | [MP-05](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-05--missing-order-messages) |
| TASK-030 | Admin second sign-in step | Authenticator code for admins, later for shops. | P1 | M | — | [MP-25](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-25--admin-second-sign-in-step) |
| TASK-031 | Shop for this event | Admins link products and rentals to an event, shown on the event page. | P1 | M | — | [MP-15](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-15--shop-for-this-event) |
| TASK-032 | Reviews from guest buyers | A guest adds a past order to their account with order number and phone, then reviews it. | P1 | M | — | [MP-07](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-07--reviews-from-guest-buyers) |
| TASK-033 | Stock list and low-stock alerts | Change stock for all options on one page, and get a daily alert when low. | P1 | M | TASK-010 for alerts | [MP-09](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-09--stock-list-and-low-stock-alerts) |
| TASK-034 | Rental availability calendar | Free and booked days before sending a request. | P1 | S | — | [MP-16](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-16--rental-availability-calendar) |
| TASK-035 | Shop holiday mode | A shop pauses new orders until a date. | P1 | S | — | [MP-10](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-10--shop-holiday-mode) |
| TASK-036 | Courier tracking links | Pick a courier from a list; the tracking number opens its tracking page. | P1 | S | Correct link for each courier | [MP-18](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-18--courier-tracking-links) |
| TASK-037 | Safer coupon limits | Minimum spend, start date, once per customer and an LKR limit. | P1 | M | — | [MP-24](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-24--safer-coupon-limits) |
| TASK-038 | Monthly shop statement | Monthly statement to print or download: sales, commission, coupons paid back, payments, balance. | P1 | S | — | [MP-21](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-21--monthly-shop-statement) |
| TASK-039 | Shop sales overview | Sales, orders, average order, best sellers and cancelled orders for a period. | P1 | M | — | [MP-08](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-08--shop-sales-overview) |
| TASK-040 | Order problem cases | A case for 'not received', 'shop not answering' or a rejected return, with a time limit for the shop. | P1 | M | TASK-013 | [MP-19](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-19--order-problem-cases) |
| TASK-041 | Report a product, shop or review | Report button with a reason; admin list. | P1 | S | — | [MP-20](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-20--report-a-product-shop-or-review) |
| TASK-042 | Shop logo and trust facts | Logo, joined date, delivery area and return rules on the shop page. | P1 | S | TASK-009 | [MP-04](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-04--shop-logo-and-trust-facts) |
| TASK-043 | Photo reviews | Up to 3 photos on a verified review. | P1 | M | TASK-009 | [MP-06](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-06--photo-reviews) |
| TASK-044 | Saved addresses | Save, edit and choose delivery addresses. | P1 | S | — | [MP-12](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-12--saved-addresses) |
| TASK-045 | Related and recently viewed products | Same category or shop on the product page, and items seen in this browser. | P1 | S | — | [MP-14](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-14--related-and-recently-viewed-products) |
| TASK-046 | Better search and filters | Size, colour, in-stock and rating filters, best-match order, small spelling mistakes allowed. | P1 | M | — | [MP-13](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-13--better-search-and-filters) |
| TASK-047 | Rental handover and deposit return | Record handed out, returned, damage and how much deposit was given back. | P1 | M | Owner rule on deposits | [MP-17](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-17--rental-handover-and-deposit-return) |
| TASK-048 | Event search data and share buttons | Event details for Google, and share by WhatsApp or link. | P1 | S | — | [MP-23](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-23--event-search-data-and-share-buttons) |
| TASK-049 | Shop performance measures | Confirmation time, late shipping, shop cancellations, returns at fault and unpaid commission. | P1 | M | — | [MP-11](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-11--shop-performance-measures) |
| TASK-050 | Sale prices and flash deals | Sale price with start and end. | P2 | L | TASK-037 | [MP-27](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-27--sale-prices-and-flash-deals) |
| TASK-051 | Event kits and bundles | One shop sells a set, or rental gear, together. | P2 | L | TASK-031, TASK-050 | [MP-28](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-28--event-kits-and-bundles) |
| TASK-052 | Organiser shops and event merchandise | Organisers send events for approval and sell merchandise in their own shop. | P2 | L | TASK-013, TASK-031 | [MP-29](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-29--organiser-shops-and-event-merchandise) |
| TASK-053 | Personalised items | Name or text on a shirt, with rules set by the shop. | P2 | M | TASK-013 | [MP-33](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-33--personalised-items) |
| TASK-054 | Back-in-stock alerts | Ask to be told when an option is back. | P2 | M | TASK-010, TASK-033 | [MP-22](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-22--back-in-stock-alerts) |
| TASK-055 | Sinhala and Tamil | Main pages, checkout and messages in three languages. | P2 | L | TASK-013, a translator | [MP-34](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-34--sinhala-and-tamil) |
| TASK-056 | Bulk product upload | Add or change products from a spreadsheet. | P2 | L | TASK-033 | [MP-30](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-30--bulk-product-upload) |
| TASK-057 | Courier connection | Book a parcel and update its status from the courier. | P2 | L | TASK-036, courier agreement | [MP-31](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-31--courier-connection) |
| TASK-058 | Saved searches and event reminders | Alert for a new match, or before an event. | P2 | M | TASK-010, TASK-046 | [MP-35](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-35--saved-searches-and-event-reminders) |
| TASK-059 | Product questions and answers | Public questions answered by the shop. | P2 | M | TASK-041 | [MP-26](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-26--product-questions-and-answers) |
| TASK-060 | Messages inside the site | Chat linked to an order or product. | P2 | L | TASK-041 | [MP-32](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-32--messages-inside-the-site) |
| TASK-061 | Personal recommendations | Suggestions from orders and wishlist. | P2 | M | TASK-045, TASK-013 | [MP-36](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-36--personal-recommendations) |
| TASK-062 | Points and referral rewards | Points on orders and invites. | P3 | XL | TASK-027 | [MP-37](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-37--points-and-referral-rewards) |
| TASK-063 | Product comparison | Compare items side by side. | P3 | S | TASK-046 | [MP-38](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-38--product-comparison) |
| TASK-064 | Make an offer | Buyer suggests a price. | P3 | M | TASK-060 | [MP-39](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-39--make-an-offer) |
| TASK-065 | Auctions | Bidding with an end time. | P3 | XL | TASK-027 | [MP-40](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-40--auctions) |
| TASK-066 | Abandoned cart messages | Reminder about items left in the cart. | P3 | M | TASK-013, TASK-010 | [MP-41](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-41--abandoned-cart-messages) |
| TASK-067 | Featured shops | Shop row on the home page. | P3 | S | TASK-042, TASK-049 | [MP-42](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-42--featured-shops) |
| TASK-068 | Platform warehouse and delivery | We store and send stock. | P3 | XL | Company decision | [MP-43](docs/MARKETPLACE_FEATURE_BACKLOG.md#mp-43--platform-warehouse-and-delivery) |
| TASK-069 | Move to Prisma 8 | Major upgrade; also lets the `overrides` in `package.json` go. Done when they are removed, `npm audit` is clean, all checks pass and a migration rehearsal shows no difference. | P3 | M | TASK-002, TASK-016 | remediation P3 |
| TASK-070 | Clean up unused uploads | Remove stored pictures that were replaced or never saved. Done when unused files go after a safe delay and files in use are never touched. | P3 | M | TASK-009 | remediation P3 |
| TASK-071 | Put the demo site online | The demo works locally; the owner's Supabase account has no free place. Done when section 9 of the [report](docs/testing/SUPABASE_DEMO_SETUP_REPORT.md) is complete. | P3 | S | A free Supabase place | Supabase demo |
| TASK-076 | Search on the home page, and shorter filters on phones | The home page has no search box, and on phones the filters push results below the first screen. Done when both are decided and built, and results show on the first screen at 360 px. | P3 | S | — | AUD-003, [minor observations](docs/testing/E2E_MARKETPLACE_DEFECTS.md#minor-observations-low) |

## DONE

| ID | Title | Date | Notes |
|---|---|---|---|
| TASK-004 | Answer "404 not found" for pages that do not exist | 2027-01-02 | Checked in `src/proxy.ts`; why: [DECISIONS.md](docs/DECISIONS.md). Shops, products, categories, events, rentals |
| TASK-003 | Bring the launch checklist up to date | 2027-01-01 | Ticks rest on read-only lookups; anything unproven is open. [LAUNCH_CHECKLIST.md](docs/LAUNCH_CHECKLIST.md) |
| TASK-002 | Update packages with published security advisories | 2027-01-01 | `npm audit` finds 0, development tools included. Prisma stays on 7; see `overrides` in [KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md) |
| TASK-001 | Engineering workflow: queue, progress, commands, CI/CD | 2027-01-01 | Pipeline: [CI_CD.md](docs/CI_CD.md) |

Built before this file existed: T-01 to T-27, T-29, T-31, T-33 to T-35, T-37, T-39 and MP-01 to MP-03. Status and what each left open: [IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md). Open parts are queued above.
