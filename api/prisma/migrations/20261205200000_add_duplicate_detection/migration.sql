CREATE EXTENSION IF NOT EXISTS pg_trgm;

ALTER TABLE "Receipt"
ADD COLUMN "duplicateReviewedAt" TIMESTAMP(3);

CREATE INDEX "Receipt_merchantName_trgm_idx"
ON "Receipt" USING GIN ("merchantName" gin_trgm_ops);
