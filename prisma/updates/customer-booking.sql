BEGIN;
DO $$ BEGIN
  CREATE TYPE "ServiceCategory" AS ENUM ('GENTS', 'LADIES_UNISEX');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
ALTER TABLE services ADD COLUMN IF NOT EXISTS category "ServiceCategory" NOT NULL DEFAULT 'LADIES_UNISEX';
UPDATE services SET category = 'GENTS'
WHERE shop_id IN (SELECT id FROM shops WHERE slug = 'demo-salon')
  AND name IN ('Men''s Classic Haircut', 'Beard Trim & Hot Towel');
ALTER TABLE customers ALTER COLUMN name DROP NOT NULL;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS booking_request_id TEXT;
ALTER TABLE appointments ADD COLUMN IF NOT EXISTS total_price DECIMAL(10,2);
CREATE UNIQUE INDEX IF NOT EXISTS appointments_booking_request_id_key ON appointments(booking_request_id);
COMMIT;
