"use server";

import { refresh } from "next/cache";
import { recordAudit } from "@/lib/admin/audit";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { couponSchema, couponToggleSchema, type CouponInput } from "./schemas";

const FIELDS = ["code", "type", "value", "expiresOn", "usageLimit"] as const;
export type CouponFormValues = Partial<Record<(typeof FIELDS)[number], string>>;
export type CouponFormState = { error?: string; ok?: boolean; values?: CouponFormValues } | undefined;

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002";
}

/** Read + validate the create form; `values` echo what was typed (React resets forms after an action). */
function parseCouponForm(formData: FormData, now: Date): { input: CouponInput; values: CouponFormValues } | { state: CouponFormState } {
  const values: CouponFormValues = {};
  for (const key of FIELDS) {
    const v = formData.get(key);
    values[key] = typeof v === "string" ? v.slice(0, 40) : "";
  }
  const parsed = couponSchema.safeParse(values);
  if (!parsed.success) return { state: { error: parsed.error.issues[0]?.message ?? "Check the coupon details.", values } };
  if (parsed.data.expiresAt && parsed.data.expiresAt.getTime() <= now.getTime()) {
    return { state: { error: "The expiry date must be today or later.", values } };
  }
  return { input: parsed.data, values };
}

const DUPLICATE = "That code is already taken. Choose another.";

// ---------- Admin (platform-wide coupons; can switch any coupon off) ----------

export async function createAdminCoupon(_prev: CouponFormState, formData: FormData): Promise<CouponFormState> {
  const admin = await requireRole(["ADMIN"]);
  const parsed = parseCouponForm(formData, new Date());
  if ("state" in parsed) return parsed.state;
  try {
    await db.$transaction(async (tx) => {
      const coupon = await tx.coupon.create({ data: { ...parsed.input, vendorId: null }, select: { id: true } });
      await recordAudit(tx, admin, "coupon.create", { type: "Coupon", id: coupon.id }, parsed.input.code);
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { error: DUPLICATE, values: parsed.values };
    throw error;
  }
  refresh();
  return { ok: true };
}

export async function setAdminCouponActive(_prev: CouponFormState, formData: FormData): Promise<CouponFormState> {
  const admin = await requireRole(["ADMIN"]);
  const parsed = couponToggleSchema.safeParse({ id: formData.get("id"), active: formData.get("active") });
  if (!parsed.success) return { error: "Unknown coupon." };
  const { id, active } = parsed.data;
  const changed = await db.$transaction(async (tx) => {
    const { count } = await tx.coupon.updateMany({ where: { id, isActive: !active }, data: { isActive: active } });
    if (count !== 1) return false;
    await recordAudit(tx, admin, active ? "coupon.enable" : "coupon.disable", { type: "Coupon", id });
    return true;
  });
  if (!changed) return { error: active ? "This coupon is already active (or no longer exists)." : "This coupon is already off (or no longer exists)." };
  refresh();
  return { ok: true };
}

// ---------- Vendor (own shop's coupons only) ----------

async function approvedVendorId(userId: string): Promise<string | null> {
  const vendor = await db.vendor.findUnique({ where: { userId }, select: { id: true, status: true } });
  return vendor?.status === "APPROVED" ? vendor.id : null;
}

export async function createVendorCoupon(_prev: CouponFormState, formData: FormData): Promise<CouponFormState> {
  const user = await requireRole(["VENDOR"]);
  const vendorId = await approvedVendorId(user.id);
  if (!vendorId) return { error: "Only approved shops can create coupons." };
  const parsed = parseCouponForm(formData, new Date());
  if ("state" in parsed) return parsed.state;
  try {
    await db.coupon.create({ data: { ...parsed.input, vendorId }, select: { id: true } });
  } catch (error) {
    if (isUniqueViolation(error)) return { error: DUPLICATE, values: parsed.values };
    throw error;
  }
  refresh();
  return { ok: true };
}

export async function setVendorCouponActive(_prev: CouponFormState, formData: FormData): Promise<CouponFormState> {
  const user = await requireRole(["VENDOR"]);
  const vendorId = await approvedVendorId(user.id);
  if (!vendorId) return { error: "Only approved shops can manage coupons." };
  const parsed = couponToggleSchema.safeParse({ id: formData.get("id"), active: formData.get("active") });
  if (!parsed.success) return { error: "Unknown coupon." };
  const { id, active } = parsed.data;
  // Scoped to the vendor's own coupons: another shop's (or an admin) coupon id matches nothing.
  const { count } = await db.coupon.updateMany({ where: { id, vendorId, isActive: !active }, data: { isActive: active } });
  if (count !== 1) return { error: "Coupon not found or already changed." };
  refresh();
  return { ok: true };
}
