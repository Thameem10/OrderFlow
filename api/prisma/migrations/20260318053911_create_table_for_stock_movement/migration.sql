-- CreateEnum
CREATE TYPE "StockMovementType" AS ENUM ('PI', 'SI', 'SR', 'SC');

-- DropForeignKey
ALTER TABLE "customers" DROP CONSTRAINT "customers_preferred_location_id_fkey";

-- AlterTable
ALTER TABLE "customers" ALTER COLUMN "preferred_location_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "product_stocks" ADD COLUMN     "trans_quantity" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "stock_movements" (
    "id" SERIAL NOT NULL,
    "sku" TEXT NOT NULL,
    "location_id" INTEGER NOT NULL,
    "qoh" INTEGER NOT NULL DEFAULT 0,
    "reserve_qty" INTEGER NOT NULL DEFAULT 0,
    "phisical_qty" INTEGER NOT NULL DEFAULT 0,
    "type" "StockMovementType" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "created_by" INTEGER,
    "updated_by" INTEGER,

    CONSTRAINT "stock_movements_pkey" PRIMARY KEY ("id")
);

-- AddForeignKey
ALTER TABLE "customers" ADD CONSTRAINT "customers_preferred_location_id_fkey" FOREIGN KEY ("preferred_location_id") REFERENCES "locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
