# Production remediation report

> 1 January 2027. Work on top of `main` at `b799fa8`. `git log` shows whether it has been committed since.
> The repository is public, so security items and the state of the live site are not described here. They are in `PRODUCTION_SECURITY_FINDINGS.local.md`, on the owner's computer only, which must not be committed.

**Decision: not ready for Production, for a pilot, or for public launch.** The code is in good shape. What blocks launch is mostly outside it: accounts, a rehearsal database, a backup, the domain, hosting plans and legal text.

## 1. Git

| Question | Answer |
|---|---|
| `main` on GitHub | `b799fa8`, with PR 2 merged |
| GitHub checks on `b799fa8` | All four passed: lint, types and unit; build; database; end to end |
| Four marketplace fixes, shop application fix, duplicate-order migration | All in `main` |
| Does merging deploy? | No. Vercel is not connected to GitHub |

## 2. Known defects

| # | Defect | State in the code |
|---|---|---|
| 1 | Wrong district after a refused checkout | Fixed in PR 2 or earlier |
| 2 | Sold stock restored by an old edit page | Fixed in PR 2 or earlier |
| 3 | Duplicate orders | Fixed in PR 2 or earlier |
| 4 | Orders kept on a shared browser | Fixed in PR 2 or earlier |
| 5 | Shop application loses typed fields | Fixed in PR 2 |
| 6 | Search needs the exact word order | **Fixed in this work** |

## 3. Fixed here

| Fix | Cause | Change | Test |
|---|---|---|---|
| **Search in any word order**, for products, rentals and Lost & Found | The whole text was matched as one phrase | Each word must match the name, description or shop (`src/lib/search.ts`) | `tests/db/search.test.ts`: 5 of 6 failed before, all pass now. Also in the browser test |
| **Shorter test-mode log** | The log held more than it needed | On Production it now says only that nothing was sent (`notifications/adapters.ts`) | `adapters.test.ts` |
| **Upload limit** | A sensible ceiling was wanted | 300 an hour for each account (`uploads/actions.ts`) | `uploads/actions.test.ts` |
| **Dates show the right day** | Five seller and admin pages used the server's time zone and US order | Sri Lanka time, as "31 Dec 2026" (`src/lib/dates.ts`) | `dates.test.ts` |
| **Search engines** (T-31) | No `robots.txt` or `sitemap.xml`; copies could be indexed | Both added. Anything except Production sends `noindex`. Demo shops and draft policies are left out | `seo.test.ts`, `headers.test.ts`, database and browser tests |
| **One Node version** | Vercel builds with 26, the checks use 22 | `engines` in `package.json` sets 22, which [overrides the Vercel setting](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions) | Build passes on 22. Not yet seen on Vercel |
| **Cart total with a problem item** | The total showed LKR 0.00 | It asks the customer to fix the item first | Types and build only |
| **"Sell with us" text** | Shops with a plan were told to choose one | The text follows the plan | Types and build only |
| **Accessibility** (T-35) | No skip link; a heading level was missing | Both added | Browser check, section 8 |

The upload limit of 300 is my choice. Change it in `src/lib/rate-limit/rules.ts`. Admin list searches still match a phrase.

## 4. Database

The full plan and checklists are in [DATABASE_RELEASE_PLAN.md](../DATABASE_RELEASE_PLAN.md). Nine migrations are expected to be waiting on Production. A local rehearsal applied them to 837 rows and left every old row unchanged. This work adds no migration.

## 5. External services

Names only were checked. "Missing" means not listed for the project in Vercel.

| Service | Settings | Production | Preview | Tested for real | What you must do |
|---|---|---|---|---|---|
| Database | `DATABASE_URL` | Set | **Missing** | Live site only | Create the Preview branch |
| Sign-in | `AUTH_SECRET` | Set | Set | Locally | Nothing |
| Google sign-in | `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Missing | Missing | No | Optional |
| Site address | `NEXT_PUBLIC_SITE_URL` | Set | Set | No | Change it to the final domain |
| Daily job | `CRON_SECRET` | Set | Set | Refuses strangers; a real run was not confirmed | Check one run |
| Cloudinary | `CLOUDINARY_CLOUD_NAME`, `_API_KEY`, `_API_SECRET` | **Missing** | Missing | No | Open an account, add keys |
| Resend | `RESEND_API_KEY`, `EMAIL_FROM` | **Missing** | Missing | No | Open an account, verify the domain |
| Notify.lk | `NOTIFY_LK_USER_ID`, `_API_KEY`, `_SENDER_ID` | **Missing** | Missing | No | Open an account, get the sender name approved |
| Message mode | `NOTIFICATIONS_MODE` | Set, value hidden | Set | No | `live` only after both services work |
| Bank details | `PLATFORM_BANK_DETAILS` | **Missing** | Missing | No | Provide the business account |
| Help contact | `HELP_WHATSAPP`, `HELP_EMAIL` | **Missing** | Missing | No | Provide at least one |
| PayHere | `PAYHERE_MODE` set; merchant and app keys missing | Partly | Partly | No | Not needed for cash on delivery. Live cards are locked in code |

No service credentials exist for the missing services, so there are no test or live keys to compare.

## 6. Shops and products

| Check | Result |
|---|---|
| 10 demo shops, 100 products | In a separate local database only. All drafts, stock 0, no photos, no orders |
| Can they be bought? | No. Checkout refuses demo shops, and drafts are not public |
| Shown as real sellers? | They carry a demo label. Their technical status is "approved" so that pages open |
| Photo rights | All 100 still need permission. None was downloaded |
| Prices | All 100 provisional; 18 have only a retail reference |
| Delivery to Sri Lanka | Confirmed for none. 2 products are not available from the store checked |
| Supplier | Named for all 100. 22 have a detail to confirm |

## 7. Business, legal and hosting

Nothing here has legal approval. Details: [POLICY_REVIEW.md](../POLICY_REVIEW.md).

| Topic | State |
|---|---|
| Terms, Privacy, Returns, Delivery, Seller terms, Prohibited items | Drafts |
| Cancellation, cash on delivery, commission and settlement | Covered inside those pages, no page of their own |
| Seller verification | Checked by eye. No written checklist |
| Account deletion | On request. The written procedure is still to be agreed |
| Domain | `acyncravers.lk` does not exist in DNS |
| SSL | Works on the Vercel address |
| Vercel plan | The audit of 1 January 2027 found Hobby, which [Vercel's terms](https://vercel.com/legal/terms) limit to personal or non-commercial use. Logs last 1 hour |
| Neon plan | Free: 1 GB, 100 compute hours, [6 hours of history](https://neon.com/docs/introduction/plans) |
| Photo storage | None until Cloudinary exists |

## 8. Test results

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
| Migration rehearsal | Passed, see the [release plan](../DATABASE_RELEASE_PLAN.md) | 0 |

**Two earlier runs of the browser test failed** (exit 1, 10-minute limit). In the first, the computer was overloaded and pages took up to 49 seconds. In the second, every step passed until the last page, `/admin/orders/<number>`, hung in a helper step of the development server. The page's code was not changed, and it opened normally in both later runs. The likely cause is low memory (8 GB, already swapping), but that is not proven. If it returns, run the test with nothing else open.

| Stage | Covered by the browser test |
|---|---|
| Seller sign-up, application, admin approval, plan payment | Yes |
| Product creation, publication, public search in any word order | Yes |
| Guest cart, checkout, order; customer account, sign-in and order | Yes |
| Seller confirms and ships; customer sees the order; admin finance | Yes |
| Phone layout of order, seller and admin pages | Yes, 390 px |
| Photos, email and SMS | Simulated |

**Not tested:** real uploads, email, SMS, PayHere, Neon, Safari, Firefox, real phones, load, and Production. The 80-check simulation from 30 December was not repeated, because its scripts are not in the project.

## 9. Action list

Groups: **A** fixed locally and verified · **B** ready for your approval · **C** needs an outside account · **D** needs a legal or business decision · **E** needs your explicit Production approval.

### P0: before any Production deployment

| Item | Group | State | What is left |
|---|---|---|---|
| P0-1 | E | Owner | See the local file |
| P0-2 Backup | E | Method rehearsed locally | Back up Production and restore it once |
| P0-3 Nine migrations | E | Rehearsed locally | Follow the release plan |
| P0-4 Preview database | C | Steps written | Create the Neon branch, set it in Vercel |
| P0-5 Release commit | B | PR 2 merged | Release the commit that holds this work |
| P0-6 Node version | A | Fixed in code | See it on the next Vercel build |

### P1: before real sellers and customers

| Item | Group | State | What is left |
|---|---|---|---|
| P1-1 Image upload | C | Code ready | Cloudinary account, then a real test |
| P1-2 Bank details | D | Open | Business account |
| P1-3 Email, SMS, help contact | C | Code ready | Accounts, then one real test to your own phone and inbox |
| P1-4 Domain | C | Open | Register it, connect it, add email records |
| P1-5 Hosting plans | C | Open | Vercel Pro, and a paid Neon plan for longer history |
| P1-6 Policies | D | Drafts | Business registration and a lawyer |
| P1-7, P1-8, P1-9, P2-2, P2-8 | C, D | Security and operations | See the local file |
| P1-10 Money decisions | D | Open | Confirm plan prices, 5% commission, 7-day returns and settlement dates. Ask an accountant about tax |
| P1-11 Final acceptance test | C | Not started | The full journey on Preview with real services and real phones |

### P2: before public launch

| Item | Group | State | What is left |
|---|---|---|---|
| P2-1 Search word order | A | Fixed | Deploy |
| P2-3 Robots and sitemap | A | Fixed | Deploy. Missing pages still answer 200 with `noindex` |
| P2-4 Home page pictures | D | Open | Decide D6: host them in the project (my pick) |
| P2-5 Load, P2-6 Safari and Firefox | C | Not tested | Needs Preview |
| P2-7 Deleting people with bookings or reviews | D | Open | Decide D5: refuse the deletion (my pick), or keep a copy |
| P2-9 Late orders and unpaid commission | D | By hand | Name who checks, and how often |

### P3: after launch

Card payments (T-38) · package updates, including a major Prisma upgrade · cleaning up unused uploads · signed-in people can still open the sign-in page · the product catalogue.

## 10. What to do next

1. Owner: deal with P0-1, described in the local file.
2. Start the slow items: business registration, lawyer, domain, Notify.lk sender name, Cloudinary and Resend accounts.
3. Create the Preview database and run the release there.
4. Connect the services on Preview and test them for real.
5. Back up Production, migrate, deploy and smoke test.
6. Then consider a small pilot: a few known sellers, cash on delivery only.
