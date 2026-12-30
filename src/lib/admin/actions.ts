"use server";

import { refresh } from "next/cache";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { slugify } from "@/lib/vendors/application";
import { recordAudit } from "./audit";
import { categoryParentError } from "./rules";
import { categorySchema, hideLostFoundPostSchema, hideProductSchema, hideRentalSchema, hideReviewSchema, idSchema } from "./schemas";

export type FormState = { error?: string; ok?: boolean } | undefined;

class Conflict extends Error {
  constructor(readonly userMessage: string) {
    super(userMessage);
  }
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002";
}

function optional(formData: FormData, key: string): string | undefined {
  const value = formData.get(key);
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

function categoryFields(formData: FormData) {
  return categorySchema.safeParse({
    name: formData.get("name"),
    slug: optional(formData, "slug"),
    parentId: optional(formData, "parentId"),
    sortOrder: optional(formData, "sortOrder") ?? "0",
  });
}

/** Runs an audited admin change; maps conflicts and duplicate slugs to form errors. */
async function guarded(run: () => Promise<void>, duplicate = "Another category already uses this slug."): Promise<FormState> {
  try {
    await run();
  } catch (error) {
    if (error instanceof Conflict) return { error: error.userMessage };
    if (isUniqueViolation(error)) return { error: duplicate };
    throw error;
  }
  refresh();
  return { ok: true };
}

// ---------- Categories ----------

export async function createCategory(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["ADMIN"]);
  const parsed = categoryFields(formData);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the category." };
  const { name, parentId, sortOrder } = parsed.data;
  const slug = parsed.data.slug ?? slugify(name);
  if (!slug) return { error: "Enter a slug (letters or digits)." };

  return guarded(() =>
    db.$transaction(async (tx) => {
      const parent = parentId
        ? await tx.category.findUnique({ where: { id: parentId }, select: { id: true, parentId: true } })
        : null;
      if (parentId && !parent) throw new Conflict("Unknown parent category.");
      const problem = categoryParentError(null, parent, false);
      if (problem) throw new Conflict(problem);
      const category = await tx.category.create({ data: { name, slug, parentId: parent?.id ?? null, sortOrder } });
      await recordAudit(tx, admin, "category.create", { type: "Category", id: category.id }, name);
    }),
  );
}

export async function updateCategory(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["ADMIN"]);
  const id = idSchema.safeParse({ id: formData.get("id") });
  const parsed = categoryFields(formData);
  if (!id.success) return { error: "Unknown category." };
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the category." };
  const { name, parentId, sortOrder } = parsed.data;
  const slug = parsed.data.slug ?? slugify(name);
  if (!slug) return { error: "Enter a slug (letters or digits)." };

  return guarded(() =>
    db.$transaction(async (tx) => {
      const current = await tx.category.findUnique({
        where: { id: id.data.id },
        select: { id: true, _count: { select: { children: true } } },
      });
      if (!current) throw new Conflict("Unknown category.");
      const parent = parentId
        ? await tx.category.findUnique({ where: { id: parentId }, select: { id: true, parentId: true } })
        : null;
      if (parentId && !parent) throw new Conflict("Unknown parent category.");
      const problem = categoryParentError(current.id, parent, current._count.children > 0);
      if (problem) throw new Conflict(problem);
      await tx.category.update({ where: { id: current.id }, data: { name, slug, parentId: parent?.id ?? null, sortOrder } });
      await recordAudit(tx, admin, "category.update", { type: "Category", id: current.id }, name);
    }),
  );
}

/** Deletes an empty category (no products, no sub-categories). */
export async function deleteCategory(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["ADMIN"]);
  const id = idSchema.safeParse({ id: formData.get("id") });
  if (!id.success) return { error: "Unknown category." };

  return guarded(() =>
    db.$transaction(async (tx) => {
      const category = await tx.category.findUnique({
        where: { id: id.data.id },
        select: { id: true, name: true, _count: { select: { products: true, children: true } } },
      });
      if (!category) throw new Conflict("Unknown category.");
      if (category._count.children > 0) throw new Conflict("Move or delete its sub-categories first.");
      if (category._count.products > 0) {
        throw new Conflict("Products (including archived ones) use this category — it can't be deleted.");
      }
      await tx.category.delete({ where: { id: category.id } });
      await recordAudit(tx, admin, "category.delete", { type: "Category", id: category.id }, category.name);
    }),
  );
}

// ---------- Product moderation ----------

/** Takes a product off the storefront (and out of checkout) with a reason the vendor sees. */
export async function hideProduct(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["ADMIN"]);
  const parsed = hideProductSchema.safeParse({ id: formData.get("id"), reason: formData.get("reason") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the reason." };
  const { id, reason } = parsed.data;

  return guarded(() =>
    db.$transaction(async (tx) => {
      const { count } = await tx.product.updateMany({
        where: { id, hiddenAt: null },
        data: { hiddenAt: new Date(), hiddenReason: reason },
      });
      if (count !== 1) throw new Conflict("This product is already hidden (or no longer exists).");
      await recordAudit(tx, admin, "product.hide", { type: "Product", id }, reason);
    }),
  );
}

export async function unhideProduct(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["ADMIN"]);
  const id = idSchema.safeParse({ id: formData.get("id") });
  if (!id.success) return { error: "Unknown product." };

  return guarded(() =>
    db.$transaction(async (tx) => {
      const { count } = await tx.product.updateMany({
        where: { id: id.data.id, hiddenAt: { not: null } },
        data: { hiddenAt: null, hiddenReason: null },
      });
      if (count !== 1) throw new Conflict("This product is not hidden.");
      await recordAudit(tx, admin, "product.unhide", { type: "Product", id: id.data.id });
    }),
  );
}

// ---------- Rental moderation ----------

/** Takes a rental off the storefront (no new bookings) with a reason the vendor sees. Confirmed bookings go on. */
export async function hideRental(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["ADMIN"]);
  const parsed = hideRentalSchema.safeParse({ id: formData.get("id"), reason: formData.get("reason") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the reason." };
  const { id, reason } = parsed.data;

  return guarded(() =>
    db.$transaction(async (tx) => {
      const { count } = await tx.rentalItem.updateMany({
        where: { id, hiddenAt: null },
        data: { hiddenAt: new Date(), hiddenReason: reason },
      });
      if (count !== 1) throw new Conflict("This rental is already hidden (or no longer exists).");
      await recordAudit(tx, admin, "rental.hide", { type: "Rental", id }, reason);
    }),
  );
}

export async function unhideRental(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["ADMIN"]);
  const id = idSchema.safeParse({ id: formData.get("id") });
  if (!id.success) return { error: "Unknown rental." };

  return guarded(() =>
    db.$transaction(async (tx) => {
      const { count } = await tx.rentalItem.updateMany({
        where: { id: id.data.id, hiddenAt: { not: null } },
        data: { hiddenAt: null, hiddenReason: null },
      });
      if (count !== 1) throw new Conflict("This rental is not hidden.");
      await recordAudit(tx, admin, "rental.unhide", { type: "Rental", id: id.data.id });
    }),
  );
}

// ---------- Review moderation ----------

/** Takes a review off the storefront (no longer shown or counted in ratings). */
export async function hideReview(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["ADMIN"]);
  const parsed = hideReviewSchema.safeParse({ id: formData.get("id"), reason: formData.get("reason") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the reason." };
  const { id, reason } = parsed.data;

  return guarded(() =>
    db.$transaction(async (tx) => {
      const { count } = await tx.review.updateMany({
        where: { id, hiddenAt: null },
        data: { hiddenAt: new Date(), hiddenReason: reason },
      });
      if (count !== 1) throw new Conflict("This review is already hidden (or no longer exists).");
      await recordAudit(tx, admin, "review.hide", { type: "Review", id }, reason);
    }),
  );
}

export async function unhideReview(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["ADMIN"]);
  const id = idSchema.safeParse({ id: formData.get("id") });
  if (!id.success) return { error: "Unknown review." };

  return guarded(() =>
    db.$transaction(async (tx) => {
      const { count } = await tx.review.updateMany({
        where: { id: id.data.id, hiddenAt: { not: null } },
        data: { hiddenAt: null, hiddenReason: null },
      });
      if (count !== 1) throw new Conflict("This review is not hidden.");
      await recordAudit(tx, admin, "review.unhide", { type: "Review", id: id.data.id });
    }),
  );
}

// ---------- Lost & Found (T-39) ----------

/** Hidden posts disappear for everyone but their poster, who sees the reason; replies on them pause. */
export async function hideLostFoundPost(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["ADMIN"]);
  const parsed = hideLostFoundPostSchema.safeParse({ id: formData.get("id"), reason: formData.get("reason") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the reason." };
  const { id, reason } = parsed.data;

  return guarded(() =>
    db.$transaction(async (tx) => {
      const { count } = await tx.lostFoundPost.updateMany({
        where: { id, hiddenAt: null },
        data: { hiddenAt: new Date(), hiddenReason: reason },
      });
      if (count !== 1) throw new Conflict("This post is already hidden (or no longer exists).");
      await recordAudit(tx, admin, "lostFound.hide", { type: "LostFoundPost", id }, reason);
    }),
  );
}

export async function unhideLostFoundPost(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["ADMIN"]);
  const id = idSchema.safeParse({ id: formData.get("id") });
  if (!id.success) return { error: "Unknown post." };

  return guarded(() =>
    db.$transaction(async (tx) => {
      const { count } = await tx.lostFoundPost.updateMany({
        where: { id: id.data.id, hiddenAt: { not: null } },
        data: { hiddenAt: null, hiddenReason: null },
      });
      if (count !== 1) throw new Conflict("This post is not hidden.");
      await recordAudit(tx, admin, "lostFound.unhide", { type: "LostFoundPost", id: id.data.id });
    }),
  );
}
