/*
  Warnings:

  - You are about to drop the `general_settings` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropTable
DROP TABLE "general_settings";

-- CreateTable
CREATE TABLE "general_setting" (
    "id" SERIAL NOT NULL,
    "inventory_simple_mode" BOOLEAN NOT NULL DEFAULT false,
    "auto_gen_category_code" BOOLEAN NOT NULL DEFAULT false,
    "auto_gen_brand_code" BOOLEAN NOT NULL DEFAULT false,
    "auto_gen_product_code" BOOLEAN NOT NULL DEFAULT false,
    "auto_gen_promotion_code" BOOLEAN NOT NULL DEFAULT false,
    "auto_gen_vendor_code" BOOLEAN NOT NULL DEFAULT false,
    "auto_gen_po_code" BOOLEAN NOT NULL DEFAULT false,
    "auto_gen_location_code" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "general_setting_pkey" PRIMARY KEY ("id")
);
