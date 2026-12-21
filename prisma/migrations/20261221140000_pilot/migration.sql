-- Pilot: the customer's answer to "would you have paid for this?"
ALTER TABLE "Request" ADD COLUMN "wouldPay" TEXT;
ALTER TABLE "Request" ADD COLUMN "wouldPayAt" DATETIME;
