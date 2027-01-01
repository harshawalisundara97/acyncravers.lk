"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { lockVendorRow } from "@/lib/subscriptions/lock";
import { getFeaturedSlots, getProductAllowance } from "@/lib/subscriptions/server";
import { planImages } from "./images";
import { featureError, featuredAllowance, limitError, nextFreeSlug, productSlugBase } from "./rules";
import { featureSchema, productIdSchema, productSchema, variantLabel, type ProductInput } from "./schemas";

export type FormState =
  | {
      error?: string;
      ok?: boolean;
      /** Stock changes refused because it moved since the form was opened: variant id → stock now. */
      currentStock?: Record<string, number>;
    }
  | undefined;

/** Stock moved while the vendor was editing it (nothing written). */
class StockChangedError extends Error {
  constructor(
    readonly variant: ProductInput["variants"][number] & { id: string },
    readonly stock: number,
  ) {
    super("Stock changed.");
  }
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002";
}

function parseJson(raw: FormDataEntryValue | null): unknown {
  if (typeof raw !== "string" || raw === "") return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function parseProduct(formData: FormData) {
  return productSchema.safeParse({
    name: formData.get("name"),
    description: formData.get("description") ?? undefined,
    categoryId: formData.get("categoryId"),
    price: formData.get("price"),
    status: formData.get("status"),
    variants: parseJson(formData.get("variants")) ?? [],
    images: parseJson(formData.get("images")) ?? [],
  });
}

/** The signed-in vendor's shop; only approved shops may change their catalogue. */
async function approvedVendor(userId: string) {
  const vendor = await db.vendor.findUnique({ where: { userId }, select: { id: true, status: true } });
  return vendor?.status === "APPROVED" ? vendor : null;
}

function variantData(v: ProductInput["variants"][number]) {
  return { size: v.size, colour: v.colour, sku: v.sku, priceCents: v.price };
}

async function categoryExists(id: string): Promise<boolean> {
  return (await db.category.count({ where: { id } })) === 1;
}

const firstIssue = (issues: { message: string }[]) => issues[0]?.message ?? "Check the product details.";

// ---------- Create ----------

/**
 * New product for the vendor's own shop, within the plan's listing limit (products + rentals).
 * The limit is counted under a vendor-row lock in the create transaction (no over-limit races).
 */
export async function createProduct(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(["VENDOR"], "/vendor/products/new");
  const parsed = parseProduct(formData);
  if (!parsed.success) return { error: firstIssue(parsed.error.issues) };
  const input = parsed.data;

  const vendor = await approvedVendor(user.id);
  if (!vendor) return { error: "Only approved vendors can add products." };
  if (!(await categoryExists(input.categoryId))) return { error: "Choose a category." };

  if (input.variants.some((v) => v.id)) return { error: "Unknown variant. Reload and try again." };
  const images = await planImages(input.images, new Set(), user.id, "products");
  if (!images.ok) return { error: images.error };

  const base = productSlugBase(input.name);
  const taken = await db.product.findMany({
    where: { vendorId: vendor.id, slug: { startsWith: base } },
    select: { slug: true },
  });

  const now = new Date();
  let blocked: string | null;
  try {
    blocked = await db.$transaction(async (tx) => {
      await lockVendorRow(tx, vendor.id);
      const limit = limitError(await getProductAllowance(vendor.id, now, tx));
      if (limit) return limit;
      await tx.product.create({
        data: {
          vendorId: vendor.id,
          categoryId: input.categoryId,
          name: input.name,
          slug: nextFreeSlug(base, taken.map((p) => p.slug)),
          description: input.description,
          priceCents: input.price,
          status: input.status,
          variants: { create: input.variants.map((v) => ({ ...variantData(v), stock: v.stock })) },
          images: { create: images.plan.create },
        },
      });
      return null;
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { error: "Another product was saved at the same time. Try again." };
    throw error;
  }
  if (blocked) return { error: blocked };
  redirect("/vendor/products");
}

// ---------- Update ----------

/**
 * Edits one of the vendor's own products. Variants/images missing from the submission are
 * deleted (order items keep their snapshots). Stock is written only where the vendor changed it, and
 * only if nothing was sold or returned since the form was opened. An archived product stays archived — use restore.
 */
export async function updateProduct(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(["VENDOR"], "/vendor/products");
  const id = productIdSchema.safeParse({ id: formData.get("id") });
  if (!id.success) return { error: "Unknown product." };
  const parsed = parseProduct(formData);
  if (!parsed.success) return { error: firstIssue(parsed.error.issues) };
  const input = parsed.data;

  const vendor = await approvedVendor(user.id);
  if (!vendor) return { error: "Only approved vendors can edit products." };

  const product = await db.product.findFirst({
    where: { id: id.data.id, vendorId: vendor.id },
    select: { id: true, status: true, variants: { select: { id: true } }, images: { select: { id: true } } },
  });
  if (!product) return { error: "Unknown product." };
  if (!(await categoryExists(input.categoryId))) return { error: "Choose a category." };

  const variantIds = new Set(product.variants.map((v) => v.id));
  if (input.variants.some((v) => v.id && !variantIds.has(v.id))) {
    return { error: "Unknown variant. Reload and try again." };
  }
  if (input.variants.some((v) => v.id && v.stockWas === undefined)) {
    return { error: "This page is out of date. Reload and try again." };
  }
  const images = await planImages(input.images, new Set(product.images.map((i) => i.id)), user.id, "products");
  if (!images.ok) return { error: images.error };

  const keptVariants = input.variants.flatMap((v) => (v.id ? [v.id] : []));
  const save = db.$transaction(async (tx) => {
    await tx.product.update({
      where: { id: product.id },
      data: {
        name: input.name,
        description: input.description,
        categoryId: input.categoryId,
        priceCents: input.price,
        ...(product.status === "ARCHIVED" ? {} : { status: input.status }),
      },
    });
    await tx.productVariant.deleteMany({ where: { productId: product.id, id: { notIn: keptVariants } } });
    for (const v of input.variants) {
      const { id } = v;
      if (!id) {
        await tx.productVariant.create({ data: { ...variantData(v), stock: v.stock, productId: product.id } });
        continue;
      }
      await tx.productVariant.update({ where: { id }, data: variantData(v) });
      if (v.stock === v.stockWas) continue;
      const { count } = await tx.productVariant.updateMany({ where: { id, stock: v.stockWas }, data: { stock: v.stock } });
      if (count === 1) continue;
      const fresh = await tx.productVariant.findUnique({ where: { id }, select: { stock: true } });
      throw new StockChangedError({ ...v, id }, fresh?.stock ?? 0);
    }
    await tx.productImage.deleteMany({
      where: { productId: product.id, id: { notIn: images.plan.keep.map((i) => i.id) } },
    });
    for (const img of images.plan.keep) {
      await tx.productImage.update({ where: { id: img.id }, data: { sortOrder: img.sortOrder } });
    }
    if (images.plan.create.length > 0) {
      await tx.productImage.createMany({ data: images.plan.create.map((img) => ({ ...img, productId: product.id })) });
    }
  });
  try {
    await save;
  } catch (error) {
    if (!(error instanceof StockChangedError)) throw error;
    const label = variantLabel(error.variant);
    return {
      error: `Stock changed while you were editing${label ? ` (${label})` : ""}: ${error.stock} left now. Nothing was saved. Check the stock number, then save again.`,
      currentStock: { [error.variant.id]: error.stock },
    };
  }

  redirect("/vendor/products");
}

// ---------- Archive / restore ----------

/** Hides the product and frees its plan slot (and its featured slot). Allowed for any of the vendor's own products. */
export async function archiveProduct(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(["VENDOR"], "/vendor/products");
  const id = productIdSchema.safeParse({ id: formData.get("id") });
  if (!id.success) return { error: "Unknown product." };
  const { count } = await db.product.updateMany({
    where: { id: id.data.id, vendor: { userId: user.id }, status: { not: "ARCHIVED" } },
    data: { status: "ARCHIVED", isFeatured: false, featuredAt: null },
  });
  if (count !== 1) return { error: "Only your non-archived products can be archived." };
  refresh();
  return { ok: true };
}

/** Archived → DRAFT, if the plan has a free listing slot (counted under the vendor-row lock). */
export async function restoreProduct(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(["VENDOR"], "/vendor/products");
  const id = productIdSchema.safeParse({ id: formData.get("id") });
  if (!id.success) return { error: "Unknown product." };
  const vendor = await approvedVendor(user.id);
  if (!vendor) return { error: "Only approved vendors can restore products." };

  const now = new Date();
  const error = await db.$transaction(async (tx) => {
    await lockVendorRow(tx, vendor.id);
    const blocked = limitError(await getProductAllowance(vendor.id, now, tx));
    if (blocked) return blocked;
    const { count } = await tx.product.updateMany({
      where: { id: id.data.id, vendorId: vendor.id, status: "ARCHIVED" },
      data: { status: "DRAFT" },
    });
    return count === 1 ? null : "Only your archived products can be restored.";
  });
  if (error) return { error };
  refresh();
  return { ok: true };
}

// ---------- Featured slots (T-19) ----------

/**
 * Features (needs an own ACTIVE, unhidden product and a free slot on the live plan) or unfeatures
 * one of the vendor's products. The vendor row is locked while counting, so two simultaneous
 * requests can't both take the last slot.
 */
export async function setProductFeatured(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(["VENDOR"], "/vendor/products");
  const parsed = featureSchema.safeParse({ id: formData.get("id"), featured: formData.get("featured") });
  if (!parsed.success) return { error: "Unknown product." };
  const { id, featured } = parsed.data;
  const vendor = await approvedVendor(user.id);
  if (!vendor) return { error: "Only approved vendors can feature products." };

  if (!featured) {
    const { count } = await db.product.updateMany({
      where: { id, vendorId: vendor.id, isFeatured: true },
      data: { isFeatured: false, featuredAt: null },
    });
    if (count !== 1) return { error: "This product is not featured." };
    refresh();
    return { ok: true };
  }

  const now = new Date();
  const slots = await getFeaturedSlots(vendor.id, now);
  const error = await db.$transaction(async (tx) => {
    await lockVendorRow(tx, vendor.id);
    const [product, used] = await Promise.all([
      tx.product.findFirst({ where: { id, vendorId: vendor.id }, select: { status: true, hiddenAt: true, isFeatured: true } }),
      tx.product.count({ where: { vendorId: vendor.id, isFeatured: true } }),
    ]);
    const blocked = featureError(product, featuredAllowance(slots, used));
    if (blocked) return blocked;
    await tx.product.update({ where: { id }, data: { isFeatured: true, featuredAt: now } });
    return null;
  });
  if (error) return { error };
  refresh();
  return { ok: true };
}
