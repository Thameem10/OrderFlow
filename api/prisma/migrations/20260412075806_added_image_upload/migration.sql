-- CreateTable
CREATE TABLE "image_uploads" (
    "id" SERIAL NOT NULL,
    "type" TEXT NOT NULL,
    "reference_id" INTEGER NOT NULL,
    "path" TEXT NOT NULL,
    "size_type" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "image_uploads_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "image_uploads_type_reference_id_idx" ON "image_uploads"("type", "reference_id");
