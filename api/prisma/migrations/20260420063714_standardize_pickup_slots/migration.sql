/*
  Warnings:

  - You are about to drop the `PickupSlot` table. If the table is not empty, all the data it contains will be lost.

*/
-- DropTable
DROP TABLE "PickupSlot";

-- CreateTable
CREATE TABLE "pickup_slots" (
    "id" SERIAL NOT NULL,
    "slot" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pickup_slots_pkey" PRIMARY KEY ("id")
);
