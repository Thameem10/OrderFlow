/*
  Warnings:

  - A unique constraint covering the columns `[type]` on the table `locations` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX "locations_type_key" ON "locations"("type");
