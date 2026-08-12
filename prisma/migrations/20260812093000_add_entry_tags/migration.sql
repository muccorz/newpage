ALTER TABLE "entries" ADD COLUMN "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

CREATE INDEX "entries_tags_idx" ON "entries" USING GIN ("tags");
