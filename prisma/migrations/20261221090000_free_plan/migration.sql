-- The free plan the customer sees before paying.
ALTER TABLE "Request" ADD COLUMN "planDraft" TEXT;
ALTER TABLE "Request" ADD COLUMN "planSentAt" DATETIME;
