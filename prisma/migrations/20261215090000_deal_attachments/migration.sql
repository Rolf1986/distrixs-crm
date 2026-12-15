-- Bestanden bij een deal (artwork, keystone-correcties). Inhoud in bytea → zit in pg_dump-backup.
CREATE TABLE "deal_attachments" (
    "id" TEXT NOT NULL,
    "deal_id" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "created_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "deal_attachments_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "deal_attachments_deal_id_idx" ON "deal_attachments"("deal_id");

ALTER TABLE "deal_attachments" ADD CONSTRAINT "deal_attachments_deal_id_fkey"
    FOREIGN KEY ("deal_id") REFERENCES "deals"("id") ON DELETE CASCADE ON UPDATE CASCADE;
