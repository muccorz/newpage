ALTER TABLE "reviews" ALTER COLUMN "rating" DROP NOT NULL;

UPDATE "reviews" SET "rating" = NULL WHERE "rating" = 0;
