-- AlterTable
ALTER TABLE "general_setting" ADD COLUMN     "advanced_stock_management" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "quantity" INTEGER NOT NULL DEFAULT 0;
