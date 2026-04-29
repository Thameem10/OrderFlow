/*
  Warnings:

  - A unique constraint covering the columns `[whatsapp_no]` on the table `customers` will be added. If there are existing duplicate values, this will fail.

*/
-- DropForeignKey
ALTER TABLE "purchase_orders" DROP CONSTRAINT "purchase_orders_delivery_location_id_fkey";

-- DropForeignKey
ALTER TABLE "purchase_orders" DROP CONSTRAINT "purchase_orders_location_id_fkey";

-- AlterTable
ALTER TABLE "company_settings" ADD COLUMN     "gst_percentage" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "purchase_orders" ALTER COLUMN "location_id" DROP NOT NULL,
ALTER COLUMN "delivery_location_id" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "customers_whatsapp_no_key" ON "customers"("whatsapp_no");

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_delivery_location_id_fkey" FOREIGN KEY ("delivery_location_id") REFERENCES "locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_orders" ADD CONSTRAINT "purchase_orders_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
