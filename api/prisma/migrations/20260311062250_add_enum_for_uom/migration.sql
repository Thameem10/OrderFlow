/*
  Warnings:

  - The values [ONE_X_ONE,ONE_X_TEN] on the enum `UOMType` will be removed. If these variants are still used in the database, this will fail.

*/
-- CreateEnum
CREATE TYPE "UOM" AS ENUM ('KG', 'G', 'PCS', 'PKT', 'BOX', 'CTN', 'SET');

-- AlterEnum
BEGIN;
CREATE TYPE "UOMType_new" AS ENUM ('1*1', '1*5', '1*10', '1*12', '1*20', '1*24', '1*30', '1*50');
ALTER TABLE "purchase_order_items" ALTER COLUMN "uom_type" TYPE "UOMType_new" USING ("uom_type"::text::"UOMType_new");
ALTER TABLE "whole_sale_prices" ALTER COLUMN "uom_type" TYPE "UOMType_new" USING ("uom_type"::text::"UOMType_new");
ALTER TYPE "UOMType" RENAME TO "UOMType_old";
ALTER TYPE "UOMType_new" RENAME TO "UOMType";
DROP TYPE "public"."UOMType_old";
COMMIT;
