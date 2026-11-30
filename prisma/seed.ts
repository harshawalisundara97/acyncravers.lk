// Idempotent seed: every write is an upsert keyed on a unique field, so it is safe to re-run.
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { hashPassword } from "../src/lib/auth/password";

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

// Placeholder tiers — prices/limits are an open decision for T-06. LKR cents.
const plans = [
  { slug: "basic", name: "Basic", priceCents: 1_500_00, maxProducts: 20, featuredSlots: 0, sortOrder: 1 },
  { slug: "pro", name: "Pro", priceCents: 3_500_00, maxProducts: 100, featuredSlots: 2, sortOrder: 2 },
  { slug: "premium", name: "Premium", priceCents: 7_500_00, maxProducts: 500, featuredSlots: 6, sortOrder: 3 },
];

const categories = [
  { slug: "t-shirts", name: "T-shirts" },
  { slug: "sunglasses", name: "Sunglasses" },
  { slug: "hand-fans", name: "Hand fans" },
  { slug: "scarves-bandanas", name: "Scarves & bandanas" },
  { slug: "glow-led", name: "Glow & LED" },
  { slug: "accessories", name: "Accessories" },
];

async function main() {
  const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  if (!adminEmail) throw new Error("SEED_ADMIN_EMAIL is not set (see .env.example)");

  const admin = await db.user.upsert({
    where: { email: adminEmail },
    update: { role: "ADMIN" },
    create: { email: adminEmail, name: "Admin", role: "ADMIN" },
  });

  // Local admin password: only set when the admin has none, so re-running never overwrites it.
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;
  if (adminPassword && !admin.passwordHash) {
    if (adminPassword.length < 8) throw new Error("SEED_ADMIN_PASSWORD must be at least 8 characters");
    await db.user.update({
      where: { id: admin.id },
      data: { passwordHash: await hashPassword(adminPassword) },
    });
  }

  for (const plan of plans) {
    await db.plan.upsert({ where: { slug: plan.slug }, update: plan, create: plan });
  }

  for (const [i, c] of categories.entries()) {
    const data = { ...c, sortOrder: i + 1 };
    await db.category.upsert({ where: { slug: c.slug }, update: data, create: data });
  }

  console.log(`Seeded admin (${adminEmail}), ${plans.length} plans, ${categories.length} categories.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
