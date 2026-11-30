-- CreateEnum
CREATE TYPE "RentalBookingStatus" AS ENUM ('REQUESTED', 'QUOTED', 'CONFIRMED', 'COMPLETED', 'DECLINED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "DepositMethod" AS ENUM ('PAYHERE', 'ON_DELIVERY');

-- CreateTable
CREATE TABLE "RentalBooking" (
    "id" TEXT NOT NULL,
    "bookingNumber" TEXT NOT NULL,
    "rentalItemId" TEXT NOT NULL,
    "vendorId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "rentalName" TEXT NOT NULL,
    "dailyPriceCents" INTEGER NOT NULL,
    "quantity" INTEGER NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "days" INTEGER NOT NULL,
    "estimateCents" INTEGER NOT NULL,
    "contactName" TEXT NOT NULL,
    "contactPhone" TEXT NOT NULL,
    "location" TEXT,
    "note" TEXT,
    "status" "RentalBookingStatus" NOT NULL DEFAULT 'REQUESTED',
    "finalPriceCents" INTEGER,
    "depositCents" INTEGER,
    "vendorNote" TEXT,
    "declineReason" TEXT,
    "depositMethod" "DepositMethod",
    "depositStatus" "PaymentStatus",
    "depositHoldUntil" TIMESTAMP(3),
    "payhereRef" TEXT,
    "quotedAt" TIMESTAMP(3),
    "confirmedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RentalBooking_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RentalBooking_bookingNumber_key" ON "RentalBooking"("bookingNumber");

-- CreateIndex
CREATE UNIQUE INDEX "RentalBooking_payhereRef_key" ON "RentalBooking"("payhereRef");

-- CreateIndex
CREATE INDEX "RentalBooking_vendorId_status_idx" ON "RentalBooking"("vendorId", "status");

-- CreateIndex
CREATE INDEX "RentalBooking_customerId_idx" ON "RentalBooking"("customerId");

-- CreateIndex
CREATE INDEX "RentalBooking_rentalItemId_status_idx" ON "RentalBooking"("rentalItemId", "status");

-- AddForeignKey
ALTER TABLE "RentalBooking" ADD CONSTRAINT "RentalBooking_rentalItemId_fkey" FOREIGN KEY ("rentalItemId") REFERENCES "RentalItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RentalBooking" ADD CONSTRAINT "RentalBooking_vendorId_fkey" FOREIGN KEY ("vendorId") REFERENCES "Vendor"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RentalBooking" ADD CONSTRAINT "RentalBooking_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
