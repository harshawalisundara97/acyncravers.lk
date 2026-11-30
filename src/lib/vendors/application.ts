import type { Role, VendorStatus } from "@/generated/prisma/enums";

/**
 * What a user may do with a vendor application, given their role and any existing one.
 * One application per user (`Vendor.userId` is unique): only a rejected one can be re-submitted.
 */
export type ApplicationGate =
  | { ok: true; mode: "create" | "resubmit" }
  | { ok: false; error: string };

export function applicationGate(role: Role, existing: { status: VendorStatus } | null): ApplicationGate {
  if (role === "ADMIN") return { ok: false, error: "Admin accounts cannot apply as vendors." };
  if (!existing) {
    return role === "CUSTOMER"
      ? { ok: true, mode: "create" }
      : { ok: false, error: "This account cannot apply as a vendor." };
  }
  switch (existing.status) {
    case "REJECTED":
      return { ok: true, mode: "resubmit" };
    case "PENDING":
      return { ok: false, error: "Your application is already under review." };
    case "APPROVED":
      return { ok: false, error: "Your vendor account is already approved." };
    case "SUSPENDED":
      return { ok: false, error: "Your vendor account is suspended. Contact support." };
  }
}

/** Only pending applications can be approved or rejected. */
export function canReview(status: VendorStatus): boolean {
  return status === "PENDING";
}

/** URL slug from a shop name: lower-case ASCII, words joined by `-`, max 50 chars. */
export function slugify(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50)
    .replace(/-+$/g, "");
  return slug || "shop";
}

/**
 * `Vendor.documentUrls` stores private Cloudinary refs `<public_id>.<format>`, not URLs:
 * the assets are `authenticated`, so links are signed on demand for admins.
 */
export function documentRef(doc: { publicId: string; format: string }): string {
  return `${doc.publicId}.${doc.format}`;
}

export function parseDocumentRef(ref: string): { publicId: string; format: string } | null {
  const dot = ref.lastIndexOf(".");
  if (dot <= 0 || dot === ref.length - 1) return null;
  return { publicId: ref.slice(0, dot), format: ref.slice(dot + 1) };
}
