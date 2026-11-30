import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { RentalForm } from "@/components/rentals/rental-form";
import { requireRole } from "@/lib/auth/guards";
import { db } from "@/lib/db";

export const metadata: Metadata = { title: "Edit rental" };

const toLkr = (cents: number) => (cents / 100).toFixed(2);

export default function EditRentalPage({ params }: PageProps<"/vendor/rentals/[id]">) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-16">
      <Link href="/vendor/rentals" className="text-sm text-neon-cyan hover:underline">
        ← Rentals
      </Link>
      <h1 className="mt-4 mb-8 font-heading text-3xl font-bold tracking-tight">Edit rental</h1>
      <Suspense fallback={<p className="text-muted-foreground">Loading…</p>}>
        <EditRental params={params} />
      </Suspense>
    </div>
  );
}

async function EditRental({ params }: { params: PageProps<"/vendor/rentals/[id]">["params"] }) {
  const { id } = await params;
  const user = await requireRole(["VENDOR"], `/vendor/rentals/${id}`);
  // Ownership: only a rental of the signed-in vendor's shop is found.
  const rental = await db.rentalItem.findFirst({
    where: { id, vendor: { userId: user.id } },
    include: { images: { orderBy: { sortOrder: "asc" }, select: { id: true, url: true } } },
  });
  if (!rental) notFound();

  return (
    <RentalForm
      defaults={{
        id: rental.id,
        name: rental.name,
        description: rental.description ?? "",
        dailyPrice: toLkr(rental.dailyPriceCents),
        deposit: rental.depositCents > 0 ? toLkr(rental.depositCents) : "",
        quantity: String(rental.quantity),
        status: rental.status,
        images: rental.images,
      }}
    />
  );
}
