/*
  Warnings:

  - You are about to drop the column `default_delivery_provider` on the `company_settings` table. All the data in the column will be lost.
  - You are about to drop the column `grab_api_key` on the `company_settings` table. All the data in the column will be lost.
  - You are about to drop the column `grab_enabled` on the `company_settings` table. All the data in the column will be lost.
  - You are about to drop the column `lalamove_api_key` on the `company_settings` table. All the data in the column will be lost.
  - You are about to drop the column `lalamove_enabled` on the `company_settings` table. All the data in the column will be lost.
  - You are about to drop the column `ninja_van_api_key` on the `company_settings` table. All the data in the column will be lost.
  - You are about to drop the column `ninja_van_enabled` on the `company_settings` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "company_settings" DROP COLUMN "default_delivery_provider",
DROP COLUMN "grab_api_key",
DROP COLUMN "grab_enabled",
DROP COLUMN "lalamove_api_key",
DROP COLUMN "lalamove_enabled",
DROP COLUMN "ninja_van_api_key",
DROP COLUMN "ninja_van_enabled",
ADD COLUMN     "default_delivery_provider_id" INTEGER;

-- CreateTable
CREATE TABLE "delivery_providers" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "api_key" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "settings" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_providers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "delivery_providers_name_key" ON "delivery_providers"("name");
