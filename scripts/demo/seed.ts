// Fills an empty demo database (run it with `npm run demo:seed`, which checks the target first). Orders go through the
// app's own checkout, delivery and accounting code, so stock, totals, commission and the books are real results.
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { placeCodOrder } from "@/lib/checkout/server";
import { demoProblems, isDemoSite } from "@/lib/demo";
import { lockOrder, onPartDelivered, writeCashRecord } from "@/lib/finance/server";
import { partTotalCents, transitionData } from "@/lib/orders/rules";
import { cancelPart } from "@/lib/orders/server";
import { SELLER_TERMS_VERSION } from "@/lib/policies/rules";
import { ADMIN_EMAIL, CATEGORIES, CUSTOMERS, DOMAIN, ORDERS, PENDING_SHOP, PLANS, SHOPS } from "./data";

const DAY = 864e5;
const now = new Date();
const daysAgo = (n: number) => new Date(now.getTime() - n * DAY);

const escapeXml = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/** A drawn picture that says it is a placeholder, kept in the database: no photo, no licence and no upload needed. */
function placeholder(name: string, colour: string): string {
  const words = name.split(" ");
  const lines: string[] = [];
  for (const w of words) {
    const last = lines.length - 1;
    if (last >= 0 && `${lines[last]} ${w}`.length <= 16) lines[last] += ` ${w}`;
    else lines.push(w);
  }
  const text = lines.map((l, i) => `<text x="300" y="${290 + (i - (lines.length - 1) / 2) * 62}" font-size="50" font-weight="700" fill="#fff">${escapeXml(l)}</text>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" font-family="sans-serif" text-anchor="middle" dominant-baseline="middle"><rect width="600" height="600" fill="#120e24"/><circle cx="300" cy="290" r="235" fill="none" stroke="${colour}" stroke-width="6" opacity=".55"/><circle cx="300" cy="290" r="255" fill="none" stroke="${colour}" stroke-width="2" opacity=".35"/>${text}<text x="300" y="568" font-size="24" letter-spacing="4" fill="${colour}">DEMO PLACEHOLDER</text></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

async function main() {
  const problems = demoProblems();
  if (!isDemoSite() || problems.length > 0) throw new Error(`Not a demo database. ${problems.join(" ")}`);
  const password = process.env.DEMO_PASSWORD ?? "";
  if (password.length < 12) throw new Error("DEMO_PASSWORD must be at least 12 characters.");
  if ((await db.user.count()) > 0) throw new Error("The database already has users. Use `npm run demo:reset -- --yes` to start again.");

  const passwordHash = await hashPassword(password);
  const person = (key: string, name: string, role: "CUSTOMER" | "VENDOR" | "ADMIN", phone?: string) =>
    db.user.create({ data: { email: `${key}@${DOMAIN}`, name, role, phone, passwordHash } });

  await db.user.create({ data: { email: ADMIN_EMAIL, name: "Demo Admin", role: "ADMIN", passwordHash } });
  await db.plan.createMany({ data: PLANS });
  await db.category.createMany({ data: Object.entries(CATEGORIES).map(([slug, name], i) => ({ slug, name, sortOrder: i + 1 })) });
  await db.platformSettings.create({ data: { id: "platform" } });
  const plans = new Map((await db.plan.findMany()).map((p) => [p.slug, p]));
  const categories = new Map((await db.category.findMany()).map((c) => [c.slug, c.id]));

  const bank = { bankName: "Demo Bank", bankBranch: "Demo Branch", bankAccountNumber: "0000000000" };
  for (const [i, s] of SHOPS.entries()) {
    const plan = plans.get(s.plan)!;
    const owner = await person(`seller-${s.key}`, s.owner, "VENDOR", `+9477000002${i}`);
    await db.vendor.create({
      data: {
        userId: owner.id, shopName: s.shopName, slug: s.slug, description: s.description, status: "APPROVED", approvedAt: daysAgo(60), createdAt: daysAgo(61),
        nicNumber: `00000000${i}V`, ...bank, bankAccountName: s.owner,
        deliveryFeeCents: s.fee, freeDeliveryOverCents: s.freeOver,
        deliveryRates: s.far ? { create: ["Jaffna", "Mannar"].map((district) => ({ district, feeCents: s.far! })) } : undefined,
        termsAccepted: { create: { version: SELLER_TERMS_VERSION } },
        // A year, so the demo shops don't close by themselves.
        subscriptions: { create: { planId: plan.id, method: "BANK", status: "ACTIVE", currentPeriodEnd: daysAgo(-365), payments: { create: { amountCents: plan.priceCents, status: "VERIFIED", periodStart: daysAgo(60), periodEnd: daysAgo(-365), verifiedAt: daysAgo(60) } } } },
        products: {
          create: s.products.map((p, n) => ({
            name: p.name, slug: p.slug, description: p.description, priceCents: p.priceCents, categoryId: categories.get(p.category)!,
            status: p.draft ? ("DRAFT" as const) : ("ACTIVE" as const), isFeatured: p.featured ?? false, featuredAt: p.featured ? daysAgo(30) : null, createdAt: daysAgo(50 - n),
            variants: { create: p.variants },
            images: { create: { url: placeholder(p.name, s.colour), alt: `Placeholder picture for ${p.name}` } },
          })),
        },
      },
    });
  }
  const applicant = await person(`seller-${PENDING_SHOP.key}`, PENDING_SHOP.owner, "CUSTOMER", "+94770000029");
  await db.vendor.create({
    data: {
      userId: applicant.id, shopName: PENDING_SHOP.shopName, slug: PENDING_SHOP.slug, description: PENDING_SHOP.description, status: "PENDING",
      nicNumber: "000000009V", ...bank, bankAccountName: PENDING_SHOP.owner, termsAccepted: { create: { version: SELLER_TERMS_VERSION } },
    },
  });
  await db.coupon.create({ data: { code: "DEMO10", type: "PERCENT", value: 10 } });
  await db.event.create({
    data: { title: "Neon Shoreline (Demo event)", slug: "neon-shoreline-demo", startsAt: daysAgo(-45), venue: "Example Beach", city: "Colombo", lineup: ["DJ Example", "Sample & Hold"], description: "A made-up event for the demo.", status: "PUBLISHED" },
  });
  const lumen = await db.vendor.findUniqueOrThrow({ where: { slug: "lumen-lab-demo" }, select: { id: true } });
  await db.rentalItem.create({
    data: { vendorId: lumen.id, name: "Laser light, 3 W", slug: "laser-light-3w", description: "A made-up rental for the demo.", dailyPriceCents: 9_500_00, depositCents: 15_000_00, quantity: 2, status: "ACTIVE", images: { create: { url: placeholder("Laser light, 3 W", "#00e5ff"), alt: "Placeholder picture for a laser light" } } },
  });

  const customers = new Map<string, { id: string; contact: (typeof CUSTOMERS)[number] }>();
  for (const c of CUSTOMERS) customers.set(c.key, { id: (await person(`customer-${c.key}`, c.name, "CUSTOMER", c.phone)).id, contact: c });

  for (const o of ORDERS) {
    const customer = o.customer ? customers.get(o.customer)! : null;
    const contact = customer
      ? { fullName: customer.contact.name, phone: customer.contact.phone, line1: customer.contact.line1, city: customer.contact.city, district: customer.contact.district }
      : { fullName: "Demo Guest", phone: "+94770000019", email: `guest@${DOMAIN}`, line1: "9 Example Close", city: "Negombo", district: "Gampaha" as const };
    const items = [];
    for (const [slug, quantity] of o.items) {
      const v = await db.productVariant.findFirstOrThrow({ where: { product: { slug }, stock: { gte: quantity } }, orderBy: { id: "asc" }, select: { id: true } });
      items.push({ variantId: v.id, quantity });
    }
    const at = (day: number) => daysAgo(Math.max(0, o.daysAgo - day));
    const placed = await placeCodOrder({ items, contact, customerId: customer?.id ?? null, now: at(0), couponCode: o.coupon ?? null });
    await db.order.update({ where: { id: placed.id }, data: { createdAt: at(0) } });
    const parts = await db.vendorOrder.findMany({ where: { orderId: placed.id }, include: { items: true, vendor: { select: { user: { select: { email: true } } } } } });

    for (const part of parts) {
      const by = part.vendor.user.email!;
      const update = (data: object) => db.vendorOrder.update({ where: { id: part.id }, data });
      await update({ createdAt: at(0) });
      if (o.to === "PENDING") continue;
      if (o.to === "CANCELLED") {
        await db.$transaction(async (tx) => {
          await lockOrder(tx, placed.id);
          await cancelPart(tx, { vendorOrderId: part.id, orderId: placed.id, from: "PENDING", by: "CUSTOMER", reason: "Ordered by mistake (demo)", now: at(0.2) });
        });
        continue;
      }
      await update(transitionData("CONFIRMED", at(0.5)));
      if (o.to === "CONFIRMED") continue;
      await update({ ...transitionData("SHIPPED", at(1), { courier: "Demo Courier", trackingNumber: `DEMO-${part.id.slice(-6).toUpperCase()}` }), codCollector: "VENDOR" });
      if (o.to === "SHIPPED") continue;
      await db.$transaction(async (tx) => {
        await lockOrder(tx, placed.id);
        await tx.vendorOrder.update({ where: { id: part.id }, data: transitionData("DELIVERED", at(3)) });
        await onPartDelivered(tx, part.id, by, at(3));
        if (o.cash) {
          const before = { id: part.id, orderId: placed.id, vendorId: part.vendorId, codCollector: "VENDOR" as const, codCollectedCents: null };
          await writeCashRecord(tx, before, { codCollector: "VENDOR", codCollectedCents: partTotalCents(part) }, by, at(3));
        }
      });
    }
    const first = parts[0].items[0];
    if (o.review && customer && first.productId) {
      await db.review.create({ data: { productId: first.productId, vendorId: parts[0].vendorId, customerId: customer.id, rating: o.review[0], comment: o.review[1], createdAt: at(4) } });
    }
  }

  const [users, products, orders] = await Promise.all([db.user.count(), db.product.count(), db.order.count()]);
  console.log(`Demo data ready: ${users} accounts, ${SHOPS.length} open shops and 1 application, ${products} products, ${orders} orders.`);
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
