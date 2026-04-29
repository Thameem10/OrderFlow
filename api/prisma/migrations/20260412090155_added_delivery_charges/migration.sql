-- AlterTable
ALTER TABLE "carts" ADD COLUMN     "delivery_fee" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "delivery_pincode" TEXT,
ADD COLUMN     "delivery_type" TEXT;

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "delivery_pincode" TEXT,
ADD COLUMN     "delivery_type" TEXT;
