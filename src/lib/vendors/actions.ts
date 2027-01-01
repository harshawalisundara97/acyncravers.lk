"use server";

import { randomBytes } from "node:crypto";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { unstable_update } from "@/auth";
import { recordAudit } from "@/lib/admin/audit";
import { requireRole, requireUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { notifyVendorReviewed, notifyVendorSuspension } from "@/lib/notifications/notify";
import { SELLER_TERMS_VERSION, TERMS_ERROR, acceptsCurrentTerms } from "@/lib/policies/rules";
import { applicationGate, slugify } from "./application";
import { contactPhoneSchema } from "./contact";
import { verifyApplicationDocuments } from "./documents";
import { rejectApplicationSchema, suspensionSchema, vendorApplicationSchema, vendorIdSchema } from "./schemas";

export type FormState = { error?: string; ok?: boolean } | undefined;

const APPLY_PATH = "/become-a-vendor";

function isUniqueViolation(error: unknown): error is { code: "P2002"; meta?: unknown } {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002";
}

/** Slug from the shop name; a random suffix is added while it is taken by another vendor. */
async function uniqueSlug(shopName: string, userId: string): Promise<string> {
  const base = slugify(shopName);
  for (let attempt = 0; attempt < 5; attempt++) {
    const slug = attempt === 0 ? base : `${base}-${randomBytes(3).toString("hex")}`;
    const taken = await db.vendor.findUnique({ where: { slug }, select: { userId: true } });
    if (!taken || taken.userId === userId) return slug;
  }
  throw new Error("Could not generate a unique shop slug.");
}

function parseDocuments(raw: FormDataEntryValue | null): unknown {
  if (typeof raw !== "string" || raw === "") return [];
  try {
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

/** Create a PENDING application, or re-submit a REJECTED one. One per user. */
export async function submitVendorApplication(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser(APPLY_PATH);
  const optional = (key: string) => {
    const value = formData.get(key);
    return typeof value === "string" && value.trim() !== "" ? value : undefined;
  };
  const parsed = vendorApplicationSchema.safeParse({
    shopName: formData.get("shopName"),
    description: optional("description"),
    phone: formData.get("phone"),
    nicNumber: formData.get("nicNumber"),
    brNumber: optional("brNumber"),
    bankName: formData.get("bankName"),
    bankBranch: formData.get("bankBranch"),
    bankAccountName: formData.get("bankAccountName"),
    bankAccountNumber: formData.get("bankAccountNumber"),
    documents: parseDocuments(formData.get("documents")),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check your details." };
  if (!acceptsCurrentTerms(formData.get("sellerTerms"))) return { error: TERMS_ERROR };

  const existing = await db.vendor.findUnique({ where: { userId: user.id }, select: { status: true } });
  const gate = applicationGate(user.role, existing);
  if (!gate.ok) return { error: gate.error };

  const { phone, documents, ...fields } = parsed.data;
  const docs = await verifyApplicationDocuments(documents, user.id);
  if (!docs.ok) return { error: docs.error };

  const phoneOwner = await db.user.findUnique({ where: { phone }, select: { id: true } });
  if (phoneOwner && phoneOwner.id !== user.id) {
    return { error: "This mobile number is already used by another account." };
  }

  const data = {
    ...fields,
    description: fields.description ?? null,
    brNumber: fields.brNumber ?? null,
    slug: await uniqueSlug(fields.shopName, user.id),
    documentUrls: docs.refs,
    status: "PENDING" as const,
    rejectionReason: null,
  };

  try {
    await db.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { phone } });
      if (gate.mode === "create") {
        await tx.vendor.create({ data: { ...data, userId: user.id, termsAccepted: { create: { version: SELLER_TERMS_VERSION } } } });
        return;
      }
      // Only a still-rejected application flips back to PENDING (guards against double submits).
      const { count } = await tx.vendor.updateMany({
        where: { userId: user.id, status: "REJECTED" },
        data,
      });
      if (count !== 1) throw new ApplicationConflict();
      const { id: vendorId } = await tx.vendor.findUniqueOrThrow({ where: { userId: user.id }, select: { id: true } });
      await acceptTerms(tx, vendorId);
    });
  } catch (error) {
    if (error instanceof ApplicationConflict || isUniqueViolation(error)) {
      return { error: "You already have an application. Refresh the page to see its status." };
    }
    throw error;
  }

  refresh();
  return { ok: true };
}

class ApplicationConflict extends Error {}

/** Records the current version once; accepting it again keeps the first date. */
async function acceptTerms(tx: Pick<typeof db, "sellerTermsAcceptance">, vendorId: string): Promise<void> {
  await tx.sellerTermsAcceptance.createMany({ data: { vendorId, version: SELLER_TERMS_VERSION }, skipDuplicates: true });
}

/** Shop: accept the current seller terms (shops from before they existed, or after a new version). */
export async function acceptSellerTerms(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(["VENDOR"], "/vendor/terms");
  if (!acceptsCurrentTerms(formData.get("sellerTerms"))) return { error: TERMS_ERROR };
  const vendor = await db.vendor.findUnique({ where: { userId: user.id }, select: { id: true } });
  if (!vendor) return { error: "No shop found for your account." };
  await acceptTerms(db, vendor.id);
  refresh();
  return { ok: true };
}

/** Admin: PENDING → APPROVED and the applicant becomes a VENDOR, atomically. */
export async function approveVendorApplication(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["ADMIN"]);
  const parsed = vendorIdSchema.safeParse({ vendorId: formData.get("vendorId") });
  if (!parsed.success) return { error: "Unknown application." };

  const approved = await db.$transaction(async (tx) => {
    const { count } = await tx.vendor.updateMany({
      where: { id: parsed.data.vendorId, status: "PENDING" },
      data: { status: "APPROVED", approvedAt: new Date(), rejectionReason: null },
    });
    if (count !== 1) return false;
    const vendor = await tx.vendor.findUniqueOrThrow({
      where: { id: parsed.data.vendorId },
      select: { userId: true },
    });
    // Never downgrade an admin; customers are promoted.
    await tx.user.updateMany({ where: { id: vendor.userId, role: "CUSTOMER" }, data: { role: "VENDOR" } });
    await recordAudit(tx, admin, "vendor.approve", { type: "Vendor", id: parsed.data.vendorId });
    return true;
  });
  if (!approved) return { error: "Only pending applications can be approved." };
  after(() => notifyVendorReviewed(parsed.data.vendorId));
  redirect("/admin/vendors");
}

/** Admin: PENDING → REJECTED with a reason the applicant sees. */
export async function rejectVendorApplication(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["ADMIN"]);
  const parsed = rejectApplicationSchema.safeParse({
    vendorId: formData.get("vendorId"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the reason." };

  const rejected = await db.$transaction(async (tx) => {
    const { count } = await tx.vendor.updateMany({
      where: { id: parsed.data.vendorId, status: "PENDING" },
      data: { status: "REJECTED", rejectionReason: parsed.data.reason },
    });
    if (count !== 1) return false;
    await recordAudit(tx, admin, "vendor.reject", { type: "Vendor", id: parsed.data.vendorId }, parsed.data.reason);
    return true;
  });
  if (!rejected) return { error: "Only pending applications can be rejected." };
  after(() => notifyVendorReviewed(parsed.data.vendorId));
  redirect("/admin/vendors");
}

/**
 * Admin: APPROVED ↔ SUSPENDED with a reason, audited. While suspended the shop, its products and rentals are off the
 * storefront and take no new orders or bookings (`visibleVendorWhere`); open orders, confirmed bookings, returns and
 * money go on as usual.
 */
async function setSuspended(suspend: boolean, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["ADMIN"]);
  const parsed = suspensionSchema.safeParse({ vendorId: formData.get("vendorId"), reason: formData.get("reason") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the reason." };
  const { vendorId, reason } = parsed.data;

  const changed = await db.$transaction(async (tx) => {
    const { count } = await tx.vendor.updateMany({
      where: { id: vendorId, status: suspend ? "APPROVED" : "SUSPENDED" },
      data: suspend
        ? { status: "SUSPENDED", suspendedAt: new Date(), suspensionReason: reason }
        : { status: "APPROVED", suspendedAt: null, suspensionReason: null },
    });
    if (count !== 1) return false;
    await recordAudit(tx, admin, suspend ? "vendor.suspend" : "vendor.restore", { type: "Vendor", id: vendorId }, reason);
    return true;
  });
  if (!changed) return { error: suspend ? "Only approved shops can be suspended." : "This shop is not suspended." };
  after(() => notifyVendorSuspension(vendorId));
  refresh();
  return { ok: true };
}

export async function suspendVendor(_prev: FormState, formData: FormData): Promise<FormState> {
  return setSuspended(true, formData);
}

export async function restoreVendor(_prev: FormState, formData: FormData): Promise<FormState> {
  return setSuspended(false, formData);
}

/** The signed-in vendor's public contact number; empty removes it. Also while suspended: customers still have open orders. */
export async function saveContactPhone(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(["VENDOR"], "/vendor/contact");
  const parsed = contactPhoneSchema.safeParse(formData.get("contactPhone"));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the number." };
  const { count } = await db.vendor.updateMany({ where: { userId: user.id }, data: { contactPhone: parsed.data } });
  if (count !== 1) return { error: "No shop found for your account." };
  refresh();
  return { ok: true };
}

/**
 * Approved applicant: refresh the session token (its role was set at sign-in) so the
 * proxy lets them into /vendor, then go there. The JWT callback re-reads the role from the DB.
 */
export async function openVendorDashboard() {
  const user = await requireUser(APPLY_PATH);
  if (user.role === "VENDOR") await unstable_update({});
  redirect("/vendor");
}
