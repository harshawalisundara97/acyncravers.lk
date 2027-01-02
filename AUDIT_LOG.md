# Audit log

What was inspected, tested and found, so that no session repeats it. Work to do is in [TASK.md](TASK.md); the rules for using this file are in [CLAUDE.md](CLAUDE.md#audits-and-issues).

**Never written here (public repository):** secrets, customer data, details of open security weaknesses. Those findings get a neutral title and a task; the details stay with the owner.

**Audit status:** `COMPLETED` for its stated scope only · `PARTIALLY_COMPLETED` · `BLOCKED` · `NEEDS_REVIEW`
**Area state:** `PASSED` inspected, nothing open · `FIXED` found, fixed and verified · `UNVERIFIED` fixed or built, not proven · `OPEN` known issue, has a task · `NOT INSPECTED`

## 1. Coverage by area

Start here. Skip an area whose files have not changed since its last check: `git diff --stat <commit>.. -- <paths>`.

| Area | Main paths | State | Last check | Not covered, or open |
|---|---|---|---|---|
| Sign-in, sign-up, roles | `src/lib/auth`, `src/auth*.ts`, `src/proxy.ts` | OPEN | AUD-008 (proxy), AUD-001, AUD-004 | TASK-006, TASK-020. Google sign-in and session expiry NOT INSPECTED |
| Attempt limits | `src/lib/rate-limit` | FIXED | AUD-004 | — |
| Shop application and approval | `src/lib/vendors` | FIXED | AUD-003, AUD-004 | Real document upload UNVERIFIED: TASK-009 |
| Plans and bank slips | `src/lib/subscriptions` | OPEN | AUD-009 (slip submission only), AUD-003 | TASK-072 |
| Products and stock | `src/lib/products` | FIXED | AUD-010 (forms), AUD-003 | — |
| Storefront, search, status codes | `src/lib/storefront`, `src/lib/search.ts` | FIXED | AUD-008, AUD-004 | Admin search: TASK-075 |
| Cart, checkout, orders | `src/lib/checkout`, `src/lib/orders` | FIXED | AUD-003 | — |
| Commission, ledger, returns | `src/lib/finance`, `src/lib/returns` | PASSED | AUD-002 | Money rules to confirm: TASK-014 |
| Coupons | `src/lib/coupons` | PASSED | AUD-002 | A valid code in the browser: NOT INSPECTED |
| Rentals and bookings | `src/lib/rentals`, `src/lib/bookings` | UNVERIFIED | AUD-010 (forms), AUD-008 (pages open) | No audit of the booking journey. TASK-026 |
| Events, Lost & Found | `src/lib/events`, `src/lib/lost-found` | UNVERIFIED | AUD-004 (search, dates) | Real photos: TASK-009 |
| Card payments | `src/lib/payhere` | UNVERIFIED | AUD-002 (live lock, signature unit tests) | Never run against PayHere: TASK-026 |
| SMS and email | `src/lib/notifications` | UNVERIFIED | AUD-004 (test mode) | Never sent for real: TASK-010 |
| Uploads | `src/lib/uploads` | UNVERIFIED | AUD-004 | Never run against Cloudinary: TASK-009 |
| Security headers | `src/lib/security`, `next.config.ts` | OPEN | AUD-004 | Content policy only reports: TASK-019 |
| Packages | `package-lock.json` | FIXED | AUD-006 | Repeats weekly on GitHub once pushed |
| Migrations | `prisma/migrations` | PASSED locally | AUD-004 | Hosted rehearsal: TASK-008 |
| CI and deploy workflows | `.github/workflows` | UNVERIFIED | AUD-009 (documents only) | Not run on GitHub since they changed |
| Hosting settings and domain | Vercel, DNS | OPEN | AUD-007 | TASK-008 to TASK-012 |
| Accessibility | `src/components` | UNVERIFIED | AUD-001, AUD-004 | Contrast and screen readers NOT INSPECTED |
| Performance | — | OPEN | AUD-001 | TASK-022; load: TASK-023 |
| Safari, Firefox, real phones | — | NOT INSPECTED | — | TASK-023, TASK-017 |
| Demo site on hosted Supabase | `scripts/demo` | UNVERIFIED | AUD-005 (local only) | TASK-071 |

## 2. Audits

Newest first. Entries before AUD-006 were written on 2027-01-02 from the linked reports; their checks were not repeated.

### AUD-010 — Refused saves in forms · COMPLETED
- **Date, source:** 2027-01-02, `36bb91e` plus TASK-005. **Task:** TASK-005.
- **Scope:** every form with typed or chosen input that did not already guard against React's reset. Forms fixed earlier (checkout, product, event, Lost & Found post and reply, shop application, `ActionForm`) were not tested again one by one.
- **Checks:** a component test fills every field and has the save refused twice, 22 cases; coupon, category and plan forms also after a successful save. With the fix switched off, 24 of 25 tests fail. In Chromium on a production build, with real refusals: sign-in, category, coupon and rental, the last three also at 360 and 1280 px.
- **Found:** far more than the three forms suspected. Rental visibility and coupon type went back to their first option while another was chosen; the plan on a bank slip, the cash collector on an order, and typed fields in most other forms were reset or wiped. **Fixed and verified.** Booking requests already passed. Order lookup sends typed values back from its real action, so it was probably safe before; that was read in the code, not tested.
- **Not covered:** choices inside a rental's booking journey beyond its forms (section 5).

### AUD-009 — Audit baseline · COMPLETED
- **Date, source:** 2027-01-02, `a378c90` plus uncommitted TASK-002 to TASK-004.
- **Scope:** every audit and test report in the repository, [KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md) and TASK.md, to find findings without a task. Code was read only to confirm the ones below. **This was not a new audit of the application.**
- **Findings:** two slips sent at once can both wait for approval → TASK-072 · admin lists search for the exact phrase only → TASK-075 · database driver warning → TASK-074 · two notes were out of date (the 404 limit, and the order lookup, which has had an attempt limit since T-25) → corrected.
- **Not turned into tasks:** the product limits listed in KNOWN_ISSUES.md. They are recorded choices or missing features, not faults.
- **Next:** see section 5.

### AUD-008 — Pages that do not exist · COMPLETED
- **Date, source:** 2027-01-02, `a378c90` plus TASK-004. **Task:** TASK-004.
- **Scope:** HTTP status of shop, product, category, event and rental pages; `src/proxy.ts`.
- **Checks:** production build on a throwaway local database with visible, hidden and draft records: 49 requests, including search bots, HEAD, in-site navigation and the protected areas. The 404 page opened in a browser, and links on it worked.
- **Found:** missing pages answered 200 (DEF-015). **Fixed and verified:** all five types answer 404, real pages 200.
- **Side findings:** the browser and database tests can fail when the computer is busy → TASK-073. The owner's local database lacks recent migrations (known, in PROGRESS.md).

### AUD-007 — Launch settings · PARTIALLY_COMPLETED
- **Date, source:** 2027-01-01, live site `e6cc496`. Login check of Preview repeated 2027-01-02. **Task:** TASK-003.
- **Scope:** Vercel project, setting names, DNS, public pages. Read-only; no secret value was read.
- **Passed:** Singapore region, no seed or test keys on Vercel, the daily job refuses strangers, Preview addresses ask for a login.
- **Open:** missing settings and domain → TASK-008 to TASK-012. **Not inspected:** the hosted database, setting values, a real run of the daily job. Detail: [LAUNCH_CHECKLIST.md](docs/LAUNCH_CHECKLIST.md).

### AUD-006 — Package advisories · COMPLETED
- **Date, source:** 2027-01-01, `a378c90` plus TASK-002. **Task:** TASK-002.
- **Scope:** `npm audit` on the whole lockfile.
- **Found:** 9 advisories in shipped packages (1 critical, 4 high, 4 moderate), 2 in development tools. **Fixed and verified:** 0 left.
- **Repeat when:** the lockfile changes, or the weekly check reports something.

### AUD-005 — Demo site · PARTIALLY_COMPLETED
- **Date, source:** 2027-01-01, `051179e` plus the work committed as `cd20784`. **Scope:** demo isolation and setup, local only. Nothing hosted was tested → TASK-071. Detail: [report](docs/testing/SUPABASE_DEMO_SETUP_REPORT.md).

### AUD-004 — Production readiness · PARTIALLY_COMPLETED
- **Date, source:** 2027-01-01, `b799fa8` plus the work committed as `051179e`.
- **Scope:** known defects, search, dates, robots and sitemap, upload limits, headers, migrations (local rehearsal), setting names, 16 public pages at four widths.
- **Result:** the code findings were fixed and verified, except those in the coverage table. Security items are kept private → TASK-007, TASK-015.
- **Not inspected:** real services, hosted database, load, Safari, Firefox, real phones. Detail: [report](docs/testing/PRODUCTION_REMEDIATION_REPORT.md).

### AUD-003 — Seller to customer simulation · COMPLETED
- **Date, source:** 2026-12-29 on `30f400b`, repeated 2026-12-30 after the fixes committed as `ca38888`.
- **Scope:** application, approval, plan, product, search, cash-on-delivery order, delivery, cash record; desktop and phone size; simulated uploads.
- **Result:** 72 of 80 checks passed, then 79. All nine defects are now fixed and verified: [defects](docs/testing/E2E_MARKETPLACE_DEFECTS.md). Same cause in other forms → TASK-005, fixed. Two layout remarks → TASK-076.
- **Not inspected:** returns, valid coupons, cash collected by a courier, free delivery. Detail: [simulation](docs/testing/E2E_MARKETPLACE_SELLER_TO_CUSTOMER_SIMULATION.md).

### AUD-002 — Cash-on-delivery accounting · COMPLETED
- **Date, source:** 2026-12-22, the branch later merged as `12dff71`. **Scope:** order parts, commission, cash, ledger, cancellations, returns, delivery fees, reports, live card lock.
- **Result:** all passed. Launch blockers it lists → TASK-008 to TASK-014. Detail: [report](docs/COD_LAUNCH_QA_REPORT.md).

### AUD-001 — Full QA audit · PARTIALLY_COMPLETED
- **Date, source:** 2026-12-01, `2bc8276`, read-only on the live site and the code.
- **Result:** 110 cases: 63 passed, 28 failed, 12 blocked, 7 not tested. 22 defects, followed up in section 3.
- **Not inspected:** anything that writes data, and the admin area. AUD-002 and AUD-003 covered much of that later, locally. Detail: [report](docs/QA_FULL_AUDIT_REPORT.md).

## 3. Findings of AUD-001 and where they ended

"Fixed" means in the code on `main` and tested. The live site is older and has none of it until TASK-016.

| Finding | State | Work |
|---|---|---|
| DEF-001 Preview and Production shared a database | OPEN | TASK-008 |
| DEF-002 Shops cannot pay a subscription | OPEN | TASK-011, TASK-026 |
| DEF-003 No attempt limits | FIXED | T-25 |
| DEF-004 Guest orders could lock up stock | FIXED | T-26 |
| DEF-005 Security headers | Headers FIXED, content policy OPEN | T-24, TASK-019 |
| DEF-006 Password reset, email verification | Reset FIXED, verification OPEN | T-27, TASK-020 |
| DEF-007 | Number never used | — |
| DEF-008 Preview public and indexable | FIXED, login verified in AUD-007 | T-31 |
| DEF-009 Test data on the live site | OPEN | TASK-016 |
| DEF-010, DEF-014 Home page jump, outside pictures | OPEN | TASK-022 |
| DEF-011 No automatic checks | FIXED; protecting `main` OPEN | T-23, TASK-018 |
| DEF-012 Records deleted with an account | OPEN | TASK-021 |
| DEF-013 Upload signing too wide | FIXED, UNVERIFIED on a real account | T-33, TASK-009 |
| DEF-015 Missing pages answered 200 | FIXED | TASK-004 |
| DEF-016 No robots or sitemap | FIXED | T-31 |
| DEF-017 Sign-in page while signed in | OPEN | TASK-006 |
| DEF-018 Documents out of date | FIXED | TASK-001, TASK-003 |
| DEF-019, DEF-021 Cart total, "Sell with us" text | UNVERIFIED: types and build only | T-34, TASK-077 |
| DEF-020 Date format | FIXED | T-34 |
| DEF-022 Accessibility gaps | FIXED | T-35 |
| DEF-023 Header too wide on phones | FIXED | T-29 |

## 4. Test results

An old pass is history, not proof: it holds only while the source, packages and environment it covers are unchanged.

| Date | Source | Suite (command) | Passed | Failed | Skipped | Notes |
|---|---|---|---|---|---|---|
| 2027-01-02 | `36bb91e` + TASK-005 | Browser (`npm run test:e2e`) | 1 | 0 | 0 | 10 min, run alone |
| 2027-01-02 | `36bb91e` + TASK-005 | Unit (`npm test`) | 859 | 0 | 0 | 84 files |
| 2027-01-02 | `36bb91e` + TASK-005 | Lint, types, `npm run build` | 3 | 0 | 0 | Database tests not repeated: no query, action or schema changed |
| 2027-01-02 | TASK-004 state | Browser, run 2 (`npm run test:e2e`) | 1 | 0 | 0 | 6.8 min, run alone. Includes the new 404 step |
| 2027-01-02 | TASK-004 state | Browser, run 1 (`npm run test:e2e`) | 0 | 1 | 0 | Sign-out passed the 60 s limit while the development server compacted its cache (25 s). → TASK-073 |
| 2027-01-02 | TASK-004 state | Database (`npm run test:db`) | 65 | 0 | 0 | Three passes in a row, alone. Before that one 5 s timeout while other suites ran → TASK-073 |
| 2027-01-02 | TASK-004 state | Unit (`npm test`) | 834 | 0 | 0 | 83 files |
| 2027-01-02 | TASK-004 state | Lint, types, `npm run build` | 3 | 0 | 0 | |
| 2027-01-01 | `a378c90` + TASK-002 | All of the above, `npm ci`, `npm audit` | All | 0 | 0 | Unit 820, database 65, browser 1 |
| 2027-01-01 | `cd20784` | GitHub checks | All | 0 | 0 | Last run on GitHub |

Older results are in the linked reports.

## 5. Recommended next audit steps

1. After the next push: read the first GitHub run of the changed workflows.
2. Booking journey from request to handover, never audited as a whole.
3. Contrast and screen reader check of the shop, cart and checkout.
4. With TASK-008: everything that needs a hosted database.
