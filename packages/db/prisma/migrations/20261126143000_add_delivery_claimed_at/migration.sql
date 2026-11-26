-- When a worker claimed the delivery; null while unclaimed
ALTER TABLE "Delivery" ADD COLUMN "claimedAt" TIMESTAMP(3);
