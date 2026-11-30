import type { Prisma } from "@/generated/prisma/client";

/**
 * Locks the vendor row until the transaction ends, so per-shop limits (listings, featured slots)
 * counted after it can't be passed by simultaneous requests. Call first inside `db.$transaction`.
 */
export async function lockVendorRow(tx: Pick<Prisma.TransactionClient, "$queryRaw">, vendorId: string): Promise<void> {
  await tx.$queryRaw`SELECT id FROM "Vendor" WHERE id = ${vendorId} FOR UPDATE`;
}
