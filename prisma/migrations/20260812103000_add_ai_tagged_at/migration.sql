ALTER TABLE "entries" ADD COLUMN "ai_tagged_at" TIMESTAMP(3);

UPDATE "entries" SET "ai_tagged_at" = CURRENT_TIMESTAMP WHERE cardinality("tags") > 0;
