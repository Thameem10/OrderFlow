-- CreateTable
CREATE TABLE "general_settings" (
    "id" SERIAL NOT NULL,
    "inventory_simple_mode" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "general_settings_pkey" PRIMARY KEY ("id")
);
