/*
  Warnings:

  - A unique constraint covering the columns `[code]` on the table `vendors` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "GstType" AS ENUM ('INCLUSIVE', 'EXCLUSIVE');

-- AlterTable
ALTER TABLE "vendors" ADD COLUMN     "country" TEXT,
ADD COLUMN     "email" TEXT,
ADD COLUMN     "gst_type" "GstType",
ADD COLUMN     "status" "EntityStatus" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "zip_code" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "vendors_code_key" ON "vendors"("code");
