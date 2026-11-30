-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "featuredAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Product_vendorId_isFeatured_idx" ON "Product"("vendorId", "isFeatured");
