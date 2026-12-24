-- CreateEnum
CREATE TYPE "LostFoundKind" AS ENUM ('LOST', 'FOUND');

-- CreateEnum
CREATE TYPE "LostFoundCategory" AS ENUM ('PHONE', 'SUNGLASSES', 'BAG_WALLET', 'KEYS_ID', 'CLOTHING', 'RAVE_GEAR', 'OTHER');

-- CreateEnum
CREATE TYPE "LostFoundPostStatus" AS ENUM ('OPEN', 'MATCHED', 'RETURNED', 'CLOSED');

-- CreateEnum
CREATE TYPE "LostFoundReplyStatus" AS ENUM ('OWNER_CHECK', 'FINDER_CHECK', 'MATCHED', 'DECLINED', 'CLOSED');

-- CreateTable
CREATE TABLE "LostFoundPost" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "LostFoundKind" NOT NULL,
    "category" "LostFoundCategory" NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "eventId" TEXT,
    "eventName" TEXT NOT NULL,
    "happenedOn" DATE NOT NULL,
    "spot" TEXT,
    "photoUrl" TEXT,
    "contactPhone" TEXT NOT NULL,
    "proofDetail" TEXT,
    "status" "LostFoundPostStatus" NOT NULL DEFAULT 'OPEN',
    "hiddenAt" TIMESTAMP(3),
    "hiddenReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LostFoundPost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LostFoundReply" (
    "id" TEXT NOT NULL,
    "postId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "photoRef" TEXT,
    "contactPhone" TEXT NOT NULL,
    "status" "LostFoundReplyStatus" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LostFoundReply_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LostFoundPost_status_hiddenAt_createdAt_idx" ON "LostFoundPost"("status", "hiddenAt", "createdAt");

-- CreateIndex
CREATE INDEX "LostFoundPost_userId_status_idx" ON "LostFoundPost"("userId", "status");

-- CreateIndex
CREATE INDEX "LostFoundPost_eventId_idx" ON "LostFoundPost"("eventId");

-- CreateIndex
CREATE INDEX "LostFoundReply_userId_status_idx" ON "LostFoundReply"("userId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "LostFoundReply_postId_userId_key" ON "LostFoundReply"("postId", "userId");

-- AddForeignKey
ALTER TABLE "LostFoundPost" ADD CONSTRAINT "LostFoundPost_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LostFoundPost" ADD CONSTRAINT "LostFoundPost_eventId_fkey" FOREIGN KEY ("eventId") REFERENCES "Event"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LostFoundReply" ADD CONSTRAINT "LostFoundReply_postId_fkey" FOREIGN KEY ("postId") REFERENCES "LostFoundPost"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LostFoundReply" ADD CONSTRAINT "LostFoundReply_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
