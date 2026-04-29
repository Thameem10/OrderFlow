-- DropForeignKey
ALTER TABLE "customers" DROP CONSTRAINT "customers_preferred_location_id_fkey";

-- AlterTable
ALTER TABLE "customers" ALTER COLUMN "preferred_location_id" DROP NOT NULL;

-- AddForeignKey
ALTER TABLE "customers" ADD CONSTRAINT "customers_preferred_location_id_fkey" FOREIGN KEY ("preferred_location_id") REFERENCES "locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
