"use server";

import { refresh } from "next/cache";
import type { Prisma } from "@/generated/prisma/client";
import { recordAudit } from "@/lib/admin/audit";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { cancelPayhereSubscription } from "@/lib/payhere/api";
import { getCardCheckoutConfig, getPayhereConfig, notifyUrl, siteUrl } from "@/lib/payhere/config";
import { checkoutHash, formatAmount } from "@/lib/payhere/hash";
import { isAutoRenewing, payhereGate, payhereOrderId } from "./payhere";
import { lockVendorRow } from "./lock";
import { LIVE_STATUSES, paidPeriod, slipGate } from "./rules";
import { bankSlipSchema, idSchema, payhereCheckoutSchema, planSchema, rejectPaymentSchema } from "./schemas";
import { verifySlip } from "./server";

export type FormState = { error?: string; ok?: boolean } | undefined;

class Conflict extends Error {}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2002";
}

/**
 * The shop's newest subscription and whether a slip waits for review, read under locks held until the transaction
 * ends. The shop lock stops checkouts and slips sent together from all passing the same check; the subscription
 * lock waits for a payment being confirmed (`applyPayhereNotify`, `verifyPayment`), so a plan just paid is seen.
 */
async function lockSubscriptionState(tx: Prisma.TransactionClient, vendorId: string) {
  await lockVendorRow(tx, vendorId);
  await tx.$queryRaw`SELECT id FROM "Subscription" WHERE "vendorId" = ${vendorId} ORDER BY "createdAt" DESC LIMIT 1 FOR UPDATE`;
  const pending = await tx.subscriptionPayment.count({ where: { status: "PENDING", subscription: { vendorId } } });
  const latest = await tx.subscription.findFirst({ where: { vendorId }, orderBy: { createdAt: "desc" } });
  return { latest, hasPendingPayment: pending > 0 };
}

function parseJson(raw: FormDataEntryValue | null): unknown {
  if (typeof raw !== "string" || raw === "") return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function planFields(formData: FormData) {
  return planSchema.safeParse({
    name: formData.get("name"),
    slug: formData.get("slug"),
    price: formData.get("price"),
    maxProducts: formData.get("maxProducts"),
    featuredSlots: formData.get("featuredSlots"),
    sortOrder: formData.get("sortOrder"),
    isActive: formData.get("isActive"),
  });
}

// ---------- Admin: plans ----------

export async function createPlan(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["ADMIN"]);
  const parsed = planFields(formData);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the plan." };
  const { price, ...rest } = parsed.data;
  try {
    await db.$transaction(async (tx) => {
      const plan = await tx.plan.create({ data: { ...rest, priceCents: price } });
      await recordAudit(tx, admin, "plan.create", { type: "Plan", id: plan.id }, rest.name);
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { error: "Another plan already uses this slug." };
    throw error;
  }
  refresh();
  return { ok: true };
}

/** Price/limit edits apply to future payments and to current subscribers' product limits. */
export async function updatePlan(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["ADMIN"]);
  const id = idSchema.safeParse({ id: formData.get("id") });
  const parsed = planFields(formData);
  if (!id.success) return { error: "Unknown plan." };
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the plan." };
  const { price, ...rest } = parsed.data;
  try {
    const updated = await db.$transaction(async (tx) => {
      const { count } = await tx.plan.updateMany({ where: { id: id.data.id }, data: { ...rest, priceCents: price } });
      if (count !== 1) return false;
      await recordAudit(tx, admin, "plan.update", { type: "Plan", id: id.data.id }, rest.name);
      return true;
    });
    if (!updated) return { error: "Unknown plan." };
  } catch (error) {
    if (isUniqueViolation(error)) return { error: "Another plan already uses this slug." };
    throw error;
  }
  refresh();
  return { ok: true };
}

/** Deletes a plan nobody has subscribed to; otherwise it must be deactivated instead. */
export async function deletePlan(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["ADMIN"]);
  const id = idSchema.safeParse({ id: formData.get("id") });
  if (!id.success) return { error: "Unknown plan." };
  const used = await db.subscription.count({ where: { planId: id.data.id } });
  if (used > 0) return { error: "This plan has subscriptions — deactivate it instead." };
  await db.$transaction(async (tx) => {
    const { count } = await tx.plan.deleteMany({ where: { id: id.data.id } });
    if (count === 1) await recordAudit(tx, admin, "plan.delete", { type: "Plan", id: id.data.id });
  });
  refresh();
  return { ok: true };
}

// ---------- Vendor: bank slip ----------

/** Approved vendor picks a plan and submits a bank-transfer slip for admin verification. */
export async function submitBankSlip(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole(["VENDOR"], "/vendor/subscription");
  const parsed = bankSlipSchema.safeParse({ planId: formData.get("planId"), slip: parseJson(formData.get("slip")) });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { error: issue?.path[0] === "slip" ? "Upload your payment slip." : (issue?.message ?? "Check the form.") };
  }

  const vendor = await db.vendor.findUnique({ where: { userId: user.id }, select: { id: true, status: true } });
  if (!vendor || vendor.status !== "APPROVED") return { error: "Only approved vendors can subscribe." };

  const plan = await db.plan.findFirst({ where: { id: parsed.data.planId, isActive: true } });
  if (!plan) return { error: "That plan is not available." };

  const slip = await verifySlip(parsed.data.slip, user.id);
  if (!slip.ok) return { error: slip.error };

  const payment = { amountCents: plan.priceCents, slipUrl: slip.ref };
  const error = await db.$transaction(async (tx) => {
    const { latest, hasPendingPayment } = await lockSubscriptionState(tx, vendor.id);
    const gate = slipGate(latest, plan.id, hasPendingPayment, new Date());
    if (!gate.ok) return gate.error;
    if (gate.mode === "renew" && latest && isAutoRenewing(latest)) {
      return "Your plan renews by card automatically. Turn off auto-renew first to pay by bank transfer.";
    }

    if (gate.mode === "new") {
      // A stale live subscription the daily job hasn't expired yet.
      if (latest && (LIVE_STATUSES as readonly string[]).includes(latest.status)) {
        await tx.subscription.update({ where: { id: latest.id }, data: { status: "EXPIRED" } });
      }
      await tx.subscription.create({
        data: { vendorId: vendor.id, planId: plan.id, method: "BANK", payments: { create: payment } },
      });
      return null;
    }
    const sub = latest!;
    if (gate.mode === "reuse") {
      await tx.subscription.update({ where: { id: sub.id }, data: { planId: plan.id, method: "BANK" } });
    }
    await tx.subscriptionPayment.create({ data: { ...payment, subscriptionId: sub.id } });
    return null;
  });
  if (error) return { error };

  refresh();
  return { ok: true };
}

// ---------- Admin: verify / reject slips ----------

/** PENDING slip → VERIFIED; the subscription becomes ACTIVE for one more month. */
export async function verifyPayment(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["ADMIN"]);
  const id = idSchema.safeParse({ id: formData.get("id") });
  if (!id.success) return { error: "Unknown payment." };
  const now = new Date();

  try {
    await db.$transaction(async (tx) => {
      const payment = await tx.subscriptionPayment.findUnique({
        where: { id: id.data.id },
        include: { subscription: { select: { id: true, vendorId: true, currentPeriodEnd: true } } },
      });
      if (!payment) throw new Conflict();
      const { start, end } = paidPeriod(payment.subscription.currentPeriodEnd, now);
      const { count } = await tx.subscriptionPayment.updateMany({
        where: { id: payment.id, status: "PENDING" },
        data: { status: "VERIFIED", periodStart: start, periodEnd: end, verifiedById: admin.id, verifiedAt: now },
      });
      if (count !== 1) throw new Conflict();
      await tx.subscription.update({
        where: { id: payment.subscription.id },
        data: { status: "ACTIVE", currentPeriodEnd: end },
      });
      await recordAudit(tx, admin, "payment.verify", { type: "SubscriptionPayment", id: payment.id });
      // One live subscription per vendor.
      await tx.subscription.updateMany({
        where: {
          vendorId: payment.subscription.vendorId,
          id: { not: payment.subscription.id },
          status: { in: [...LIVE_STATUSES, "PENDING"] },
        },
        data: { status: "EXPIRED" },
      });
    });
  } catch (error) {
    if (error instanceof Conflict) return { error: "Only pending payments can be verified." };
    throw error;
  }
  refresh();
  return { ok: true };
}

/** PENDING slip → REJECTED with a reason the vendor sees. The subscription is unchanged. */
export async function rejectPayment(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole(["ADMIN"]);
  const parsed = rejectPaymentSchema.safeParse({ id: formData.get("id"), reason: formData.get("reason") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the reason." };
  const rejected = await db.$transaction(async (tx) => {
    const { count } = await tx.subscriptionPayment.updateMany({
      where: { id: parsed.data.id, status: "PENDING" },
      data: { status: "REJECTED", rejectionReason: parsed.data.reason, verifiedById: admin.id, verifiedAt: new Date() },
    });
    if (count !== 1) return false;
    await recordAudit(tx, admin, "payment.reject", { type: "SubscriptionPayment", id: parsed.data.id }, parsed.data.reason);
    return true;
  });
  if (!rejected) return { error: "Only pending payments can be rejected." };
  refresh();
  return { ok: true };
}

// ---------- Vendor: PayHere card auto-renew ----------

export type PayhereCheckout =
  | { ok: true; action: string; fields: Record<string, string> }
  | { ok?: false; error: string };

function splitName(name: string | null, fallback: string): { first: string; last: string } {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  const first = parts[0] ?? fallback;
  return { first: first.slice(0, 50), last: (parts.slice(1).join(" ") || first).slice(0, 50) };
}

/**
 * Prepares a PayHere recurring checkout (monthly, until cancelled) for the chosen plan and returns
 * the signed form fields; the browser posts them to PayHere. Nothing becomes ACTIVE here — only a
 * verified notification (`/api/payhere/notify`) activates or extends the subscription.
 */
export async function startPayhereCheckout(formData: FormData): Promise<PayhereCheckout> {
  const user = await requireRole(["VENDOR"], "/vendor/subscription");
  const config = getCardCheckoutConfig();
  if (!config) return { error: "Card payments are not available yet. Pay by bank transfer below." };

  const parsed = payhereCheckoutSchema.safeParse({
    planId: formData.get("planId"),
    phone: formData.get("phone") ?? "",
    address: formData.get("address") ?? "",
    city: formData.get("city") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form." };
  if (!user.email) return { error: "Add an email address to your account before paying by card." };

  const vendor = await db.vendor.findUnique({ where: { userId: user.id }, select: { id: true, status: true, shopName: true } });
  if (!vendor || vendor.status !== "APPROVED") return { error: "Only approved vendors can subscribe." };
  const plan = await db.plan.findFirst({ where: { id: parsed.data.planId, isActive: true } });
  if (!plan) return { error: "That plan is not available." };
  if (plan.priceCents <= 0) return { error: "This plan can't be paid by card." };

  const now = new Date();
  const target = await db.$transaction(async (tx): Promise<{ id: string } | { error: string }> => {
    const { latest, hasPendingPayment } = await lockSubscriptionState(tx, vendor.id);
    const gate = payhereGate(latest, plan.id, hasPendingPayment, now);
    if (!gate.ok) return { error: gate.error };
    if (gate.mode === "new") {
      return tx.subscription.create({ data: { vendorId: vendor.id, planId: plan.id, method: "PAYHERE" } });
    }
    if (gate.mode === "reuse") {
      await tx.subscription.update({ where: { id: latest!.id }, data: { planId: plan.id, method: "PAYHERE" } });
    }
    // "renew": a live plan paid by slip switches to PayHere when the first charge is confirmed.
    return latest!;
  });
  if ("error" in target) return target;

  const orderId = payhereOrderId(target.id, now);
  const amount = formatAmount(plan.priceCents);
  const name = splitName(user.name, vendor.shopName);
  const back = `${siteUrl()}/vendor/subscription`;
  return {
    ok: true,
    action: `${config.baseUrl}/pay/checkout`,
    fields: {
      merchant_id: config.merchantId,
      return_url: `${back}?payhere=return`,
      cancel_url: `${back}?payhere=cancelled`,
      notify_url: notifyUrl(),
      first_name: name.first,
      last_name: name.last,
      email: user.email,
      phone: parsed.data.phone,
      address: parsed.data.address,
      city: parsed.data.city,
      country: "Sri Lanka",
      order_id: orderId,
      items: `${plan.name} plan (monthly) — ${vendor.shopName}`.slice(0, 100),
      currency: "LKR",
      recurrence: "1 Month",
      duration: "Forever",
      amount,
      hash: checkoutHash(config.merchantId, orderId, amount, "LKR", config.merchantSecret),
    },
  };
}

/** Stops PayHere auto-renew for the vendor's live subscription; the paid period still runs out. */
export async function cancelAutoRenew(): Promise<FormState> {
  const user = await requireRole(["VENDOR"], "/vendor/subscription");
  const config = getPayhereConfig();
  if (!config) return { error: "Card payments are not available right now." };
  const vendor = await db.vendor.findUnique({ where: { userId: user.id }, select: { id: true } });
  if (!vendor) return { error: "Only vendors can do this." };
  const sub = await db.subscription.findFirst({
    where: { vendorId: vendor.id, method: "PAYHERE", payhereSubId: { not: null }, status: { in: [...LIVE_STATUSES] } },
    orderBy: { currentPeriodEnd: "desc" },
  });
  if (!sub?.payhereSubId) return { error: "Auto-renew is not on." };

  const result = await cancelPayhereSubscription(config, sub.payhereSubId);
  if (!result.ok) return { error: result.error };
  await db.subscription.updateMany({ where: { id: sub.id, payhereSubId: sub.payhereSubId }, data: { payhereSubId: null } });
  refresh();
  return { ok: true };
}
