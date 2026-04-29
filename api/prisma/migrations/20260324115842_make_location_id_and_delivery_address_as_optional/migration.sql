-- DropForeignKey
ALTER TABLE "orders" DROP CONSTRAINT "orders_location_id_fkey";

-- DropForeignKey
ALTER TABLE "stock_movements" DROP CONSTRAINT "stock_movements_location_id_fkey";

-- AlterTable
ALTER TABLE "orders" ALTER COLUMN "location_id" DROP NOT NULL,
ALTER COLUMN "delivery_address" DROP NOT NULL;

-- AlterTable
ALTER TABLE "stock_movements" ALTER COLUMN "location_id" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
