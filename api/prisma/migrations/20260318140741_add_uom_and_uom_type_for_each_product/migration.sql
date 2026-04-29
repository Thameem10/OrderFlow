-- CreateTable
CREATE TABLE "product_uoms" (
    "id" SERIAL NOT NULL,
    "product_id" INTEGER NOT NULL,
    "uom" "UOM" NOT NULL,
    "uom_type" "UOMType" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_uoms_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "product_uoms_product_id_uom_uom_type_key" ON "product_uoms"("product_id", "uom", "uom_type");

-- AddForeignKey
ALTER TABLE "product_uoms" ADD CONSTRAINT "product_uoms_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
