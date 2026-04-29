-- CreateTable
CREATE TABLE "delivery_charges" (
    "id" SERIAL NOT NULL,
    "pincodes" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_charges_pkey" PRIMARY KEY ("id")
);
