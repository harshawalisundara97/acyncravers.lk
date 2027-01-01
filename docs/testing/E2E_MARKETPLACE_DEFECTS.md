# Marketplace simulation: defects by priority

Found on 29 December 2026 at commit `30f400b`. Test results are in [E2E_MARKETPLACE_SELLER_TO_CUSTOMER_SIMULATION.md](E2E_MARKETPLACE_SELLER_TO_CUSTOMER_SIMULATION.md).
**Update, 29 December 2026:** defects 1–4 were fixed, and defect 6 with them. Defects 8 and 9 were found and fixed on 30 December. Defect 5 was fixed on 1 January 2027. Defect 7 was fixed on 1 January 2027. The steps and causes below describe the code before the fixes.

| # | Priority | Defect | Before pilot? | Status |
|---|---|---|---|---|
| 1 | High | An order can be saved with the wrong delivery district | Yes | Fixed, verified |
| 2 | High | Editing a product puts sold stock back on sale | Yes | Fixed, verified |
| 3 | High/Medium | A repeated checkout request creates two orders | Yes | Fixed, verified |
| 4 | High/Medium (privacy) | The next person on a shared browser sees the last customer's orders | Yes | Fixed, verified |
| 5 | Medium | A refused shop application clears the typed fields | Advisable | Fixed 1 January 2027, verified |
| 6 | Low/Medium | A refused product form resets category and visibility | No | Fixed, verified |
| 7 | Low/Medium | Search needs the words in the exact order | No | Fixed 1 January 2027, verified |
| 8 | Low/Medium | After a lost answer, a corrected address is ignored without notice | Advisable | Fixed, verified |
| 9 | Low | Order lists saved in browsers before fix 4 still work until they expire | Check before release | Fixed, verified |

**Verified on 30 December 2026:** a fresh check on a local production build passed all original tests for defects 1–4 and 6, and 28 of 30 new edge cases. The two failures were defects 8 and 9, which were then fixed as well (see below and Part A, section A10). Unit 746 of 746, database 48 of 48, end to end 1 of 1, lint, TypeScript and build all pass with exit code 0. Evidence is in [Part A of the simulation report](E2E_MARKETPLACE_SELLER_TO_CUSTOMER_SIMULATION.md).

## 1. An order can be saved with the wrong delivery district (High)

**Steps**
1. Add a product to the cart and open checkout.
2. Choose the district Kandy and type an invalid phone number.
3. Place the order. It is refused, correctly.
4. Correct the phone number and place the order again.

**Expected:** the order goes to Kandy.
**Actual:** after the refusal the District box shows Ampara, the first in the list, while the fee and total still belong to Kandy. The order is saved for Ampara. If the two fees differ, the order is refused instead with a message that the price or delivery fee just changed.

**Evidence:** checks E-2b and X-2; order ACR-261229-SPNAZC; [after the refusal](e2e-marketplace-simulation/DEF1-checkout-after-refusal.jpg), [saved order](e2e-marketplace-simulation/DEF-wrong-district-order.jpg). It happened 4 out of 4 times on the development server and 4 out of 4 on a local production build, for guests and signed-in customers, on desktop and phone sizes.

**Cause:** React resets the form after each submission. The remount in `src/components/cart/checkout-form.tsx` (lines 64 and 164), meant to protect the district, does not.
**Fixed:** checkout no longer goes through React's form reset, so the district and everything typed stay after a refusal.

## 2. Editing a product puts sold stock back on sale (High)

**Steps**
1. A seller opens the edit page of a product with 5 in stock.
2. A customer buys 2, leaving 3.
3. The seller changes only the description and saves.

**Expected:** stock stays at 3.
**Actual:** stock returns to 5, so the shop can sell items it does not have.

**Evidence:** check X-1.
**Cause:** `src/lib/products/actions.ts` (lines 156–157) writes the stock number that was on the form when it was opened.
**Fixed:** saving a product changes stock only if the seller edited the number. If stock has moved since the page was opened, nothing is saved and the form shows the current number. Testing this also showed that reopening a product straight after saving displayed the old details; that is fixed too.

## 3. A repeated checkout request creates two orders (High/Medium)

**Steps**
1. Send the same checkout request twice, as a network retry would; or
2. Open checkout in two tabs with the same cart and place the order in both.

**Expected:** one order, stock 10 → 9.
**Actual:** two orders, stock 10 → 8. The customer could be sent, and asked to pay for, both.

**Evidence:** checks N-10a and N-10b. Double-clicking, refreshing and going back are safe (E-3, E-5).
**Cause:** `placeOrder` in `src/lib/checkout/actions.ts` and the order creation in `src/lib/checkout/server.ts` (line 183) have nothing to recognise a repeated request.
**Fixed:** each cart has a random key, shared by all tabs and renewed when the cart changes. It is stored with the order, so a repeat by the same customer returns the first order, takes no more stock and sends no second message. This adds the column `Order.checkoutKey` (migration `20261229150000_order_checkout_key`), which must be applied to each database before the new code runs.

## 4. The next person on a shared browser sees the last customer's orders (High/Medium, privacy)

**Steps**
1. A signed-in customer places an order, then signs out.
2. In the same browser, open the orders page signed out, or sign in as someone else.

**Expected:** the first customer's order is not visible.
**Actual:** the order opens with the customer's address and phone number, and the second account also lists it.

**Evidence:** check N-6b; [screenshot](e2e-marketplace-simulation/DEF-shared-browser-orders.jpg). It needs the same browser: from another browser, access is refused (N-6).
**Cause:** the `acr_my_orders` cookie lasts 30 days and is not cleared by sign-out (`src/lib/auth/actions.ts`, line 67). `src/lib/checkout/recent-orders.ts` (line 38) accepts it even for an order that belongs to another account.
**Fixed:** orders placed while signed in are no longer remembered in the browser, and signing out clears the list. A guest's own orders stay visible on that browser, as intended, until someone signs out there or 30 days pass.

## 5. A refused shop application clears the typed fields (Medium)

**Steps:** fill in the shop application with an invalid phone number and submit.
**Expected:** the error appears and the other answers stay.
**Actual:** the error appears, but every typed field is empty. Uploaded documents are kept. A new seller must type everything again and may give up.

**Evidence:** seen during check A-2.
**Cause:** the form reset described in defect 1, on fields that do not keep their values (`src/components/vendors/vendor-application-form.tsx`, line 63).
**Fixed:** the form no longer lets React reset it, so everything typed stays after a refusal. The end-to-end test covers it.

## 6. A refused product form resets category and visibility (Low/Medium)

**Steps:** on the product form choose a category and "Active", enter an invalid price, and save.
**Expected:** both choices stay.
**Actual:** they show "Choose…" and "Draft (hidden)". Also confirmed on a local production build.

**Evidence:** check X-3.
**Cause:** the same form reset, in `src/components/products/product-form.tsx`. `PROGRESS.md` had noted this as possible but unchecked.
**Fixed:** the product form uses the same approach as defect 1. This was needed for fix 2: otherwise a refused stock change would have switched the product to Draft.

## 7. Search needs the words in the exact order (Low/Medium)

**Steps:** search for "backpack holographic" when the product is "E2E Holographic Festival Backpack".
**Expected:** the product is found.
**Actual:** no results. Single words and exact partial phrases work.

**Evidence:** check D-4b.
**Cause:** `src/lib/storefront/catalog.ts` (line 78) looks for the whole search text as one phrase.
**Fixed:** each word is matched separately, in any order, and all of them are needed (`src/lib/search.ts`). Rentals and Lost & Found use it too. `tests/db/search.test.ts` and the end-to-end test cover it.

## 8. After a lost answer, a corrected address is ignored without notice (Low/Medium)

This is a side effect of fix 3. Before it, the same steps made two orders.

**Steps**
1. Place an order, and lose the connection after the server saves it but before the page answers.
2. Reload checkout, type a different address and place the order again with the same cart.

**Expected:** the new address is used, or the customer is told the order was already placed.
**Actual:** the first order opens with the old address, under "Thank you — order placed". The customer may not notice. They can still cancel it before it ships.

**Evidence:** check R3-k; [screenshot](e2e-marketplace-simulation/after-fixes/NEW-old-address-after-lost-answer.jpg).
**Fixed:** a repeat with different contact, address, coupon or payment details still makes no second order, but the order page now says "You already placed this order, so the details you just entered were not saved", and how to put it right. A card order is not sent on to PayHere in this case; the customer sees the order first. The steps above describe the code before this fix.

## 9. Order lists saved in browsers before fix 4 still work until they expire (Low)

**Steps:** use a browser whose `acr_my_orders` cookie was saved before the fix and holds a signed-in customer's order. Open that order while signed out.
**Expected:** not found.
**Actual:** the order opens, with address and phone number. This lasts until someone signs out on that browser, or 30 days.

**Evidence:** check R4-g. New orders are not affected (R4-a to R4-f).
**Who is affected:** `PROGRESS.md` says the live site still runs a version from before this cookie was introduced. If that is right, only test browsers hold such lists.
**Fixed:** the cookie is now called `acr_guest_orders`, so old lists are ignored. Guests with older orders look them up once by order number and phone.

## Minor observations (Low)

- The homepage loads its main pictures from another company's site, `cdn.21st.dev` (`src/components/ui/liquid-sculpture-hero.tsx`, lines 1113–1116). They disappear if that site is unavailable.
- The homepage has no search box.
- On phones, the search filters push the results below the first screen.
- Some dates are shown month first, such as 1/29/2027, which Sri Lankan readers may misread.
- Missing shop and product pages show "not found" but return a success code. This was already known.
