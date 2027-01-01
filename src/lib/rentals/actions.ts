"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { planImages } from "@/lib/products/images";
import { limitError, nextFreeSlug } from "@/lib/products/rules";
import { lockVendorRow } from "@/lib/subscriptions/lock";
import { getProductAllowance } from "@/lib/subscriptions/server";
import { rentalSlugBase } from "./rules";
import { rentalIdSchema, rentalSchema, type RentalInput } from "./schemas";

export type FormState = { error?: string; ok?: boolean } | undefined;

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

function parseRental(formData: FormData) {
  return rentalSchema.safeParse({
    name: formData.get("name"),
    description: formData.get("description") ?? undefined,
    dailyPrice: formData.get("dailyPrice"),
    deposit: formData.get("deposit") ?? undefined,
    quantity: formData.get("quantity"),
    status: formData.get("status"),
    images: parseJson(formData.get("images")) ?? [],
  });
}

/** The signed-in vendor's shop; only approved shops may change their rentals. */
async function approvedVendor(userId: string) {
  const vendor = await db.vendor.findUnique({ where: { userId }, select: { id: true, status: true } });
  return vendor?.status === "APPROVED" ? vendor : null;
}

function rentalData(input: RentalInput) {
  return {
    name: input.name,
    description: input.description,
    dailyPriceCents: input.dailyPrice,
    depositCents: input.deposit,
    quantity: input.quantity,
  };
}

const firstIssue = (issues: { message: string }[]) => issues[0]?.message ?? "Check the rental details.";

/**
 * New rental for the vendor's own shop. Rentals share the plan's listing limit with products; it is
 * counted under a vendor-row lock in the create transaction, so simultaneous creates can't pass it.
 */
export async function createRental(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(["VENDOR"], "/vendor/rentals/new");
  const parsed = parseRental(formData);
  if (!parsed.success) return { error: firstIssue(parsed.error.issues) };
  const input = parsed.data;

  const vendor = await approvedVendor(user.id);
  if (!vendor) return { error: "Only approved vendors can add rentals." };
  const images = await planImages(input.images, new Set(), user.id, "rentals");
  if (!images.ok) return { error: images.error };

  const base = rentalSlugBase(input.name);
  const taken = await db.rentalItem.findMany({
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
      await tx.rentalItem.create({
        data: {
          ...rentalData(input),
          vendorId: vendor.id,
          slug: nextFreeSlug(base, taken.map((r) => r.slug)),
          status: input.status,
          images: { create: images.plan.create },
        },
      });
      return null;
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { error: "Another rental was saved at the same time. Try again." };
    throw error;
  }
  if (blocked) return { error: blocked };
  redirect("/vendor/rentals");
}

/** Edits one of the vendor's own rentals; images missing from the submission are deleted. Archived stays archived. */
export async function updateRental(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(["VENDOR"], "/vendor/rentals");
  const id = rentalIdSchema.safeParse({ id: formData.get("id") });
  if (!id.success) return { error: "Unknown rental." };
  const parsed = parseRental(formData);
  if (!parsed.success) return { error: firstIssue(parsed.error.issues) };
  const input = parsed.data;

  const vendor = await approvedVendor(user.id);
  if (!vendor) return { error: "Only approved vendors can edit rentals." };

  const rental = await db.rentalItem.findFirst({
    where: { id: id.data.id, vendorId: vendor.id },
    select: { id: true, status: true, images: { select: { id: true } } },
  });
  if (!rental) return { error: "Unknown rental." };
  const images = await planImages(input.images, new Set(rental.images.map((i) => i.id)), user.id, "rentals");
  if (!images.ok) return { error: images.error };

  await db.$transaction(async (tx) => {
    await tx.rentalItem.update({
      where: { id: rental.id },
      data: { ...rentalData(input), ...(rental.status === "ARCHIVED" ? {} : { status: input.status }) },
    });
    await tx.rentalImage.deleteMany({
      where: { rentalItemId: rental.id, id: { notIn: images.plan.keep.map((i) => i.id) } },
    });
    for (const img of images.plan.keep) {
      await tx.rentalImage.update({ where: { id: img.id }, data: { sortOrder: img.sortOrder } });
    }
    if (images.plan.create.length > 0) {
      await tx.rentalImage.createMany({ data: images.plan.create.map((img) => ({ ...img, rentalItemId: rental.id })) });
    }
  });

  redirect("/vendor/rentals");
}

/** Takes the rental off the storefront and frees its listing slot. */
export async function archiveRental(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(["VENDOR"], "/vendor/rentals");
  const id = rentalIdSchema.safeParse({ id: formData.get("id") });
  if (!id.success) return { error: "Unknown rental." };
  const { count } = await db.rentalItem.updateMany({
    where: { id: id.data.id, vendor: { userId: user.id }, status: { not: "ARCHIVED" } },
    data: { status: "ARCHIVED" },
  });
  if (count !== 1) return { error: "Only your non-archived rentals can be archived." };
  refresh();
  return { ok: true };
}

/** Archived → DRAFT, if the plan has a free listing slot (counted under the vendor-row lock). */
export async function restoreRental(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(["VENDOR"], "/vendor/rentals");
  const id = rentalIdSchema.safeParse({ id: formData.get("id") });
  if (!id.success) return { error: "Unknown rental." };
  const vendor = await approvedVendor(user.id);
  if (!vendor) return { error: "Only approved vendors can restore rentals." };

  const now = new Date();
  const error = await db.$transaction(async (tx) => {
    await lockVendorRow(tx, vendor.id);
    const blocked = limitError(await getProductAllowance(vendor.id, now, tx));
    if (blocked) return blocked;
    const { count } = await tx.rentalItem.updateMany({
      where: { id: id.data.id, vendorId: vendor.id, status: "ARCHIVED" },
      data: { status: "DRAFT" },
    });
    return count === 1 ? null : "Only your archived rentals can be restored.";
  });
  if (error) return { error };
  refresh();
  return { ok: true };
}
