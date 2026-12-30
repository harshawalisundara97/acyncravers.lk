-- CreateTable
CREATE TABLE "SellerTermsAcceptance" (
    "id" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SellerTermsAcceptance_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SellerTermsAcceptance_vendorId_version_key" ON "SellerTermsAcceptance"("vendorId", "version");

-- AddForeignKey
ALTER TABLE "SellerTermsAcceptance" ADD CONSTRAINT "SellerTermsAcceptance_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;
