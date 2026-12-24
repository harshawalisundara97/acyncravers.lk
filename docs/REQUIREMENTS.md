# acyncravers.lk — Requirements

> Product decisions and data model. Tasks and status live in [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md).
> Original planning doc: [archive/PLAN-2026-11-23.md](archive/PLAN-2026-11-23.md).

## Product
Multi-vendor marketplace in Sri Lanka for EDM party and event essentials (t-shirts, sunglasses, hand fans, scarves, glow/LED, accessories), plus party-gear rentals (lights, sound), admin-posted event listings and a community Lost & Found.

## Decisions (owner, 2026-11-23)
| Area | Decision |
|---|---|
| Market | Sri Lanka only, LKR |
| Platform revenue | Tiered monthly vendor subscription (Basic / Pro / Premium) + 5% commission on the discounted item subtotal of delivered orders, never on delivery fees (owner, 2026-12-22; replaces "no commission"; admin can change it for new orders) |
| Coupon cost | The platform pays for platform coupons, a shop for its own ([COD_LAUNCH_PLAN.md](COD_LAUNCH_PLAN.md) section 4) |
| Subscription payment | PayHere recurring card **or** bank transfer (slip upload, admin verifies) |
| Customer payment | Cash on Delivery at launch; PayHere online is off until a marketplace model is confirmed (owner, 2026-12-22) |
| COD money | The shop or its courier collects it unless an admin records otherwise; shops pay commission by bank transfer ([COD_LAUNCH_PLAN.md](COD_LAUNCH_PLAN.md)) |
| Returns | COD orders, within 7 days of delivery by default; refunds are paid outside the site and recorded |
| Delivery | Each vendor ships, sets its own fee (flat, per district, free above an amount) and enters courier + tracking number |
| Vendor onboarding | Application form (NIC/BR, shop details) → admin approval |
| Rentals | Booking request: customer picks dates → vendor quotes/confirms → deposit |
| Events | Admin-only, info-only (date, venue, lineup, poster, external ticket link) |
| Lost & Found (2026-12-24) | Anyone signed in posts lost or found items; the owner must prove ownership and the finder confirm before the two see each other's number |
| Checkout | Guest checkout + optional account |
| Customer extras | Reviews & ratings, wishlist, SMS/email order updates, coupons |
| Platforms | Responsive web only |
| Look | Dark neon rave theme |
| Rollout | Phased: 1 marketplace → 2 engagement → 3 rentals & events |

## Planned stack
Next.js (App Router) + TypeScript · Tailwind + shadcn/ui · PostgreSQL + Prisma · Auth.js · PayHere · Cloudinary (or R2) · Notify.lk / Text.lk SMS · Resend email · Vercel · Zod · Vitest + Playwright.

## Data model
- `User` (role `CUSTOMER|VENDOR|ADMIN`, phone, email) · `Address`
- `Vendor` (shop name, slug, logo, NIC/BR no., docs, bank details, status `PENDING|APPROVED|REJECTED|SUSPENDED`)
- `Plan` (name, monthly LKR price, max products, featured slots) · `Subscription` (vendor, plan, status, period end, method `PAYHERE|BANK`) · `SubscriptionPayment` (amount, slip URL, PayHere ref, verified by)
- `Category` · `Product` · `ProductVariant` (size/colour, stock) · `ProductImage`
- `Order` (customer or guest phone/email, method `PAYHERE|COD`, payment status) · `VendorOrder` (`PENDING→CONFIRMED→SHIPPED→DELIVERED|CANCELLED`, courier, tracking no.) · `OrderItem`
- `RentalItem` (vendor, daily price, deposit, qty) · `RentalBooking` (dates, `REQUESTED→QUOTED→CONFIRMED→COMPLETED|DECLINED`, final price)
- `Event` (title, date, venue, lineup, poster, ticket URL)
- `LostFoundPost` (`LOST|FOUND`, item, event, private phone + proof, `OPEN→MATCHED→RETURNED|CLOSED`) · `LostFoundReply` (one per person per post, `OWNER_CHECK→FINDER_CHECK→MATCHED|DECLINED|CLOSED`)
- `Review` (verified purchase) · `WishlistItem` · `Coupon` (admin-wide or vendor-scoped, % or fixed, expiry, usage limit)
- `VendorDeliveryRate` (fee per district) · `VendorLedgerEntry` (append-only, signed amounts) · `ReturnRequest` + items · marketplace settings (commission rate, return window)

Business rules:
- One cart checkout = one `Order` + one `VendorOrder` per vendor.
- A shop and its products are public only while the vendor is `APPROVED` with an active subscription; product count is capped by plan.

## External accounts (owner)
- PayHere merchant account (sandbox first; recurring billing enabled) + business registration
- Notify.lk / Text.lk SMS account + sender ID
- Domain acyncravers.lk DNS → Vercel
