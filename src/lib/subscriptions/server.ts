import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { getCloudinaryConfig, isOwnUpload, privateDownloadUrl, verifyUploadSignature } from "@/lib/uploads/cloudinary";
import { TOO_LARGE } from "@/lib/uploads/limits";
import { hasOversizedUpload } from "@/lib/uploads/stored-size";
import { documentRef, parseDocumentRef } from "@/lib/vendors/application";
import type { UploadedDocument } from "@/lib/vendors/schemas";
import { LIVE_STATUSES, productAllowance, visibilityCutoff, type ProductAllowance } from "./rules";

/** `db` or an interactive transaction (`tx`). */
type Client = Pick<Prisma.TransactionClient, "subscription" | "product" | "rentalItem">;

/** The vendor's subscription that currently keeps the shop public (with its plan), or `null`. */
export async function getLiveSubscription(vendorId: string, now: Date, client: Client = db) {
  return client.subscription.findFirst({
    where: { vendorId, status: { in: [...LIVE_STATUSES] }, currentPeriodEnd: { gt: visibilityCutoff(now) } },
    orderBy: { currentPeriodEnd: "desc" },
    include: { plan: true },
  });
}

/**
 * Plan listing limit helper: how many more products or rentals the vendor may create. The plan's
 * `maxProducts` covers both (T-20); archived ones don't count; no live subscription → limit 0.
 * To enforce it, call inside the create transaction after `lockVendorRow` and pass `tx`.
 */
export async function getProductAllowance(vendorId: string, now: Date, client: Client = db): Promise<ProductAllowance> {
  const notArchived = { vendorId, status: { not: "ARCHIVED" as const } };
  const [live, products, rentals] = await Promise.all([
    getLiveSubscription(vendorId, now, client),
    client.product.count({ where: notArchived }),
    client.rentalItem.count({ where: notArchived }),
  ]);
  return productAllowance(live?.plan.maxProducts ?? null, products + rentals);
}


/** Featured slots on the vendor's live plan; no live subscription → 0. */
export async function getFeaturedSlots(vendorId: string, now: Date): Promise<number> {
  const live = await getLiveSubscription(vendorId, now);
  return live?.plan.featuredSlots ?? 0;
}

/**
 * Daily expiry job: live subscriptions past their grace period → EXPIRED, then
 * ACTIVE ones past their period end → PAST_DUE. Idempotent.
 */
export async function runSubscriptionExpiry(now: Date): Promise<{ expired: string[]; pastDue: string[] }> {
  const expired = await db.subscription.updateManyAndReturn({
    where: { status: { in: [...LIVE_STATUSES] }, currentPeriodEnd: { lte: visibilityCutoff(now) } },
    data: { status: "EXPIRED" },
    select: { id: true },
  });
  const pastDue = await db.subscription.updateManyAndReturn({
    where: { status: "ACTIVE", currentPeriodEnd: { lte: now } },
    data: { status: "PAST_DUE" },
    select: { id: true },
  });
  // Ids of the subscriptions this run changed (each transition happens once, so each notice is sent once).
  return { expired: expired.map((s) => s.id), pastDue: pastDue.map((s) => s.id) };
}

/** Checks a submitted slip is a genuine upload into this user's private `payment-slips` folder, within the size limit. */
export async function verifySlip(slip: UploadedDocument, userId: string): Promise<{ ok: true; ref: string } | { ok: false; error: string }> {
  const config = getCloudinaryConfig();
  if (!config) return { ok: false, error: "Slip uploads are not configured yet." };
  const genuine =
    isOwnUpload(slip.publicId, "payment-slips", userId) &&
    verifyUploadSignature({ public_id: slip.publicId, version: slip.version, signature: slip.signature }, config.apiSecret);
  if (!genuine) return { ok: false, error: "The slip upload could not be verified. Upload it again." };
  if (await hasOversizedUpload(config, "payment-slips", [slip.publicId])) return { ok: false, error: TOO_LARGE };
  return { ok: true, ref: documentRef(slip) };
}

/** Short-lived signed link to a private slip (admin only), or `null` when unavailable. */
export function slipLink(ref: string | null): string | null {
  const config = getCloudinaryConfig();
  const asset = ref ? parseDocumentRef(ref) : null;
  return config && asset ? privateDownloadUrl(config, asset) : null;
}

/** Bank account vendors transfer subscription fees to (env `PLATFORM_BANK_DETAILS`, one line per row). */
export function platformBankDetails(): string[] {
  return (process.env.PLATFORM_BANK_DETAILS ?? "")
    .split(/\\n|\n|\|/)
    .map((line) => line.trim())
    .filter(Boolean);
}
