-- CreateTable
CREATE TABLE "whole_sale_prices" (
    "id" SERIAL NOT NULL,
    "product_id" INTEGER NOT NULL,
    "sku" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "uom" TEXT NOT NULL,
    "uom_type" "UOMType" NOT NULL,
    "quantity" INTEGER NOT NULL,
    "selling_price" DOUBLE PRECISION NOT NULL,
    "created_by" INTEGER NOT NULL,
    "updated_by" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "whole_sale_prices_pkey" PRIMARY KEY ("id")
);
