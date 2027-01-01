import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SuspensionControls } from "@/components/admin/suspension-controls";
import { ReviewActions } from "@/components/vendors/review-actions";
import { requireRole } from "@/lib/auth/guards";
import { auditLabel } from "@/lib/admin/rules";
import { formatDateTime } from "@/lib/dates";
import { db } from "@/lib/db";
import { formatOrderDate } from "@/lib/orders/rules";
import { SELLER_TERMS_VERSION } from "@/lib/policies/rules";
import { canReview } from "@/lib/vendors/application";
import { documentLinks } from "@/lib/vendors/documents";

export const metadata: Metadata = { title: "Review vendor application" };

export default function AdminVendorPage({ params }: PageProps<"/admin/vendors/[id]">) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-16">
      <Link href="/admin/vendors" className="text-sm text-neon-cyan hover:underline">
        ← All applications
      </Link>
      <Suspense fallback={<p className="mt-8 text-muted-foreground">Loading…</p>}>
        <VendorReview params={params} />
      </Suspense>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid gap-1 py-2 sm:grid-cols-3">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="break-words sm:col-span-2">{value || "—"}</dd>
    </div>
  );
}

function termsStatus(accepted: { version: string; acceptedAt: Date }[]): string {
  const list = accepted.map((t) => `Accepted ${t.version} on ${formatOrderDate(t.acceptedAt)}`);
  if (!accepted.some((t) => t.version === SELLER_TERMS_VERSION)) list.unshift(`Current version (${SELLER_TERMS_VERSION}) not accepted`);
  return list.join(" · ");
}

async function VendorReview({ params }: { params: PageProps<"/admin/vendors/[id]">["params"] }) {
  await requireRole(["ADMIN"], "/admin/vendors");
  const { id } = await params;
  const vendor = await db.vendor.findUnique({
    where: { id },
    include: { user: { select: { name: true, email: true, phone: true } }, termsAccepted: { orderBy: { acceptedAt: "desc" } } },
  });
  if (!vendor) notFound();
  const history = await db.adminAuditLog.findMany({
    where: { targetType: "Vendor", targetId: vendor.id },
    orderBy: { createdAt: "desc" },
  });
  // Signed links expire after a few minutes; reload the page for fresh ones.
  const documents = documentLinks(vendor.documentUrls);

  return (
    <>
      <h1 className="mt-4 font-heading text-3xl font-bold tracking-tight">{vendor.shopName}</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Status: <span className="text-foreground">{vendor.status}</span> · updated{" "}
        {formatDateTime(vendor.updatedAt)}
      </p>

      <dl className="mt-8 divide-y divide-border">
        <Row label="Applicant" value={`${vendor.user.name ?? ""} <${vendor.user.email ?? "no email"}>`} />
        <Row label="Mobile" value={vendor.user.phone} />
        <Row label="Public contact" value={vendor.contactPhone} />
        <Row label="Seller terms" value={termsStatus(vendor.termsAccepted)} />
        <Row label="Shop slug" value={vendor.slug} />
        <Row label="Description" value={vendor.description} />
        <Row label="NIC" value={vendor.nicNumber} />
        <Row label="BR" value={vendor.brNumber} />
        <Row label="Bank" value={[vendor.bankName, vendor.bankBranch].filter(Boolean).join(" — ")} />
        <Row label="Account" value={[vendor.bankAccountName, vendor.bankAccountNumber].filter(Boolean).join(" · ")} />
        {vendor.suspendedAt && <Row label="Suspended" value={`${formatOrderDate(vendor.suspendedAt)}: ${vendor.suspensionReason ?? ""}`} />}
        {vendor.rejectionReason && <Row label="Rejection reason" value={vendor.rejectionReason} />}
      </dl>

      <h2 className="mt-10 font-heading text-xl font-semibold">Documents</h2>
      <p className="mt-1 text-xs text-muted-foreground">Private files — links expire in 5 minutes.</p>
      <ul className="mt-4 grid gap-4 sm:grid-cols-2">
        {documents.map((doc, i) => (
          <li key={doc.ref} className="rounded-lg border border-border p-3">
            {doc.url ? (
              <a href={doc.url} target="_blank" rel="noreferrer noopener" className="block">
                {/* eslint-disable-next-line @next/next/no-img-element -- short-lived private link, not optimizable */}
                <img src={doc.url} alt={`Document ${i + 1}`} className="max-h-64 w-full object-contain" />
                <span className="mt-2 block text-sm text-neon-cyan">Open document {i + 1}</span>
              </a>
            ) : (
              <span className="text-sm text-muted-foreground">Document {i + 1} unavailable (uploads not configured).</span>
            )}
          </li>
        ))}
      </ul>

      {history.length > 0 && (
        <>
          <h2 className="mt-10 font-heading text-xl font-semibold">Review history</h2>
          <ul className="mt-2 text-sm text-muted-foreground">
            {history.map((h) => (
              <li key={h.id}>
                {formatOrderDate(h.createdAt)} — {auditLabel(h.action)} by {h.actorEmail}
                {h.note && ` — ${h.note}`}
              </li>
            ))}
          </ul>
        </>
      )}

      {(vendor.status === "APPROVED" || vendor.status === "SUSPENDED") && <SuspensionControls vendorId={vendor.id} suspended={vendor.status === "SUSPENDED"} />}

      {canReview(vendor.status) && (
        <section className="mt-12">
          <h2 className="mb-4 font-heading text-xl font-semibold">Decision</h2>
          <ReviewActions vendorId={vendor.id} />
        </section>
      )}
    </>
  );
}
