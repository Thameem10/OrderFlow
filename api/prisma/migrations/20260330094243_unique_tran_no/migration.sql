/*
  Warnings:

  - A unique constraint covering the columns `[tran_no]` on the table `purchase_orders` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[tran_no]` on the table `stock_adjustments` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateIndex
CREATE UNIQUE INDEX "purchase_orders_tran_no_key" ON "purchase_orders"("tran_no");

-- CreateIndex
CREATE UNIQUE INDEX "stock_adjustments_tran_no_key" ON "stock_adjustments"("tran_no");
