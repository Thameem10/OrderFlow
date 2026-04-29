/*
  Warnings:

  - Made the column `country` on table `vendors` required. This step will fail if there are existing NULL values in that column.
  - Made the column `email` on table `vendors` required. This step will fail if there are existing NULL values in that column.
  - Made the column `gst_type` on table `vendors` required. This step will fail if there are existing NULL values in that column.
  - Made the column `zip_code` on table `vendors` required. This step will fail if there are existing NULL values in that column.

*/
-- AlterTable
ALTER TABLE "vendors" ALTER COLUMN "country" SET NOT NULL,
ALTER COLUMN "email" SET NOT NULL,
ALTER COLUMN "gst_type" SET NOT NULL,
ALTER COLUMN "gst_type" SET DEFAULT 'INCLUSIVE',
ALTER COLUMN "zip_code" SET NOT NULL;
