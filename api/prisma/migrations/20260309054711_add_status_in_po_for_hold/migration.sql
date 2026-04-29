/*
  Warnings:

  - A unique constraint covering the columns `[phone]` on the table `users` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "POStatus" AS ENUM ('OPEN', 'HOLD');

-- AlterTable
ALTER TABLE "purchase_orders" ADD COLUMN     "status" "POStatus" NOT NULL DEFAULT 'OPEN';
