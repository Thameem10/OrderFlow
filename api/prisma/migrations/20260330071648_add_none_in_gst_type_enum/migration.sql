/*
  Warnings:

  - The values [COMPLETED,CANCELLED] on the enum `SAStatus` will be removed. If these variants are still used in the database, this will fail.

*/
-- AlterEnum
ALTER TYPE "GstType" ADD VALUE 'NONE';

-- AlterEnum
BEGIN;
CREATE TYPE "SAStatus_new" AS ENUM ('OPEN', 'HOLD');
ALTER TABLE "public"."stock_adjustments" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "stock_adjustments" ALTER COLUMN "status" TYPE "SAStatus_new" USING ("status"::text::"SAStatus_new");
ALTER TYPE "SAStatus" RENAME TO "SAStatus_old";
ALTER TYPE "SAStatus_new" RENAME TO "SAStatus";
DROP TYPE "public"."SAStatus_old";
ALTER TABLE "stock_adjustments" ALTER COLUMN "status" SET DEFAULT 'OPEN';
COMMIT;

-- AlterTable
ALTER TABLE "vendors" ALTER COLUMN "gst_type" SET DEFAULT 'NONE';
