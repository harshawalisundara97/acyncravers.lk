# Policy pages: what to decide before launch (MP-01)

The six pages under `/policies/` are **drafts**. They describe how the site works today. They are not legal advice, and no lawyer has checked them. Each open point shows on the page as **[To confirm: …]**.

## Decided by the owner (2026-12-22)
| Topic | Decision |
|---|---|
| Sending orders | Confirm within 1 working day, send within 3, both counted from the order |
| Return cost | The shop pays if it was at fault; the customer pays for a change of mind |
| Return times | The shop answers within 2 working days and refunds within 5 after it gets the items |
| Minimum age | 18 to order, rent or open a shop |
| Rental gear late, damaged or lost | Daily price per late day; real repair or replacement cost with proof; deposit first |
| Cancelling a confirmed booking | Full deposit back until 3 days before; later the shop may keep it; everything back if the shop cancels |
| Settling | Monthly, paid by the 7th; may suspend after a reminder and 14 days late |
| Raising commission | 30 days' notice |
| Plan fees | No refund, except unused days if the suspension was a mistake or the site closes |
| Keeping data | Orders and money 6 years (lawyer to confirm); accounts until deletion is asked for; shop documents 1 year after closing; rejected applications 6 months |
| Data questions | The owner, through the Help page |

**The site doesn't do these by itself.** Someone must: check late orders and returns, remind and suspend shops that pay late, tell shops 30 days before raising commission, and delete old applications, documents and accounts.

## Still open
1. **Register the business**, then add its name, number and address to Terms and Privacy.
2. In which countries Cloudinary, Notify.lk, Resend, Google and PayHere keep data. Remove from the Privacy page any service you don't use at launch.

## Ask the lawyer
1. **Direction 91** of the Consumer Affairs Authority ([Gazette 2332/15](https://caa.gov.lk/web/images/Direction/English/sec10/91_E.pdf), 17 May 2023) covers online sellers and platforms. **We could not open the official text**, so the drafts were not checked against it. Ask what must be shown about you and each shop, whether customers get a cooling-off period to cancel, any time limits for refunds, and whether the pages are needed in Sinhala and Tamil.
2. What acyncravers.lk is responsible for when a shop sells something faulty or doesn't deliver; limits of liability; how disputes are settled.
3. **Personal Data Protection Act** (key parts start on 1 January 2027): the legal ground for each use, NIC photos, data kept abroad, time to answer requests, how customers complain.
4. The decisions above: are 6 years for orders, the age limit, and the rental deposit and late charges allowed and fair?
5. The prohibited items list: is it complete and correct?
6. Whether the tick box and the saved version and date are enough proof that a shop accepted the terms.

## Making the text final
1. Edit the pages in `src/app/policies/` and `src/components/policies/seller-terms.tsx`, and remove every `<ToConfirm>`.
2. Change `SELLER_TERMS_VERSION` in `src/lib/policies/rules.ts` from `draft-2` to the start date, for example `2027-01-15`. The draft notices disappear. A test fails if any open point is left.
3. Every shop is then asked to accept the final version, even if it accepted the draft.

Do this **before** the pages go live. Change the version again whenever the meaning of the seller terms changes.
