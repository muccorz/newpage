ALTER TABLE "entries" ADD COLUMN "bangumi_id" INTEGER;

CREATE UNIQUE INDEX "entries_category_bangumi_id_key" ON "entries"("category", "bangumi_id");
