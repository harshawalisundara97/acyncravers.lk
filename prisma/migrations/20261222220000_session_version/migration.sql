-- Lets a password reset end older sessions (T-27). Adds one column; everyone stays signed in.
-- AlterTable
ALTER TABLE "User" ADD COLUMN     "sessionVersion" INTEGER NOT NULL DEFAULT 0;
