/*
  Warnings:

  - A unique constraint covering the columns `[phone]` on the table `users` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "users" ADD COLUMN     "avatar_url" TEXT,
ADD COLUMN     "bio" TEXT,
ADD COLUMN     "currency" TEXT DEFAULT 'SGD',
ADD COLUMN     "date_format" TEXT DEFAULT 'DD/MM/YYYY',
ADD COLUMN     "language" TEXT DEFAULT 'en',
ADD COLUMN     "phone" TEXT,
ADD COLUMN     "settings" JSONB DEFAULT '{}',
ADD COLUMN     "timezone" TEXT DEFAULT 'Asia/Singapore';

-- CreateIndex
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");
