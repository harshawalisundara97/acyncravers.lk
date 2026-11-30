import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EMPTY_PRODUCT, ProductForm } from "@/components/products/product-form";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { limitError } from "@/lib/products/rules";
import { getProductAllowance } from "@/lib/subscriptions/server";

export const metadata: Metadata = { title: "Add product" };

export default function NewProductPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-16">
      <Link href="/vendor/products" className="text-sm text-neon-cyan hover:underline">
        ← Products
      </Link>
      <h1 className="mt-4 mb-8 font-heading text-3xl font-bold tracking-tight">Add product</h1>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <NewProduct />
      </Suspense>
    </div>
  );
}

async function NewProduct() {
  const user = await requireRole(["VENDOR"], "/vendor/products/new");
  const vendor = await db.vendor.findUnique({ where: { userId: user.id }, select: { id: true, status: true } });
  if (!vendor || vendor.status !== "APPROVED") {
    return <p className="text-muted-foreground">Your vendor account is not approved, so you can&apos;t add products.</p>;
  }
  const blocked = limitError(await getProductAllowance(vendor.id, new Date()));
  if (blocked) {
    return (
      <p className="text-muted-foreground" role="status">
        {blocked}{" "}
        <Link href="/vendor/subscription" className="text-neon-cyan hover:underline">
          Manage plan →
        </Link>
      </p>
    );
  }
  const categories = await db.category.findMany({ orderBy: { sortOrder: "asc" }, select: { id: true, name: true } });
  return <ProductForm categories={categories} defaults={EMPTY_PRODUCT} />;
}
