-- Research memory: every venue or provider a research ticket has found.
CREATE TABLE "Place" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "key" TEXT NOT NULL,
    "track" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameEn" TEXT,
    "category" TEXT,
    "address" TEXT,
    "phone" TEXT,
    "url" TEXT,
    "priceMinKrw" INTEGER,
    "priceMaxKrw" INTEGER,
    "priceBasis" TEXT,
    "bookingChannel" TEXT,
    "foreignerNotes" TEXT,
    "confidence" TEXT NOT NULL DEFAULT 'MEDIUM',
    "rating" REAL,
    "reviewCount" INTEGER,
    "ratingSource" TEXT,
    "timesFound" INTEGER NOT NULL DEFAULT 1,
    "lastRequestCode" TEXT,
    "firstSeenAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "Place_key_key" ON "Place"("key");
CREATE INDEX "Place_track_lastSeenAt_idx" ON "Place"("track", "lastSeenAt");
