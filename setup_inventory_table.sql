-- ============================================
-- SUPABASE INVENTORY TABLE SETUP
-- ============================================
-- This script ensures your inventory table has all required columns
-- Run this in your Supabase SQL Editor

-- Step 1: Check if the keywords column exists, if not, add it
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'inventory' 
        AND column_name = 'keywords'
    ) THEN
        ALTER TABLE inventory ADD COLUMN keywords text[];
        RAISE NOTICE 'Added keywords column to inventory table';
    ELSE
        RAISE NOTICE 'Keywords column already exists';
    END IF;
END $$;

-- Step 2: Check if the price_per_day column exists (in case you named it differently)
DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'inventory' 
        AND column_name = 'price_per_day'
    ) THEN
        ALTER TABLE inventory ADD COLUMN price_per_day NUMERIC(10, 2) DEFAULT 0;
        RAISE NOTICE 'Added price_per_day column to inventory table';
    ELSE
        RAISE NOTICE 'price_per_day column already exists';
    END IF;
END $$;

-- Step 3: Update existing items with phonetic keyword variations
-- Customize these based on your actual inventory items

-- Example: Vratam Pita (commonly misrecognized as "buddha pita")
UPDATE inventory 
SET keywords = ARRAY['vratam', 'pita', 'vratham', 'buddha', 'budda', 'vrat', 'pitha', 'peeta', 'wraatam']
WHERE item_name ILIKE '%vratam%' OR item_name ILIKE '%pita%';

-- Example: Puja/Pooja Decoration Kit
UPDATE inventory 
SET keywords = ARRAY['puja', 'pooja', 'pujaa', 'poojah', 'decoration', 'kit', 'decor']
WHERE item_name ILIKE '%puja%' OR item_name ILIKE '%pooja%';

-- Example: Folding Chair
UPDATE inventory 
SET keywords = ARRAY['folding', 'chair', 'chairs', 'seat', 'seating']
WHERE item_name ILIKE '%folding chair%';

-- Example: Folding Table
UPDATE inventory 
SET keywords = ARRAY['folding', 'table', 'tables', 'desk']
WHERE item_name ILIKE '%folding table%';

-- Example: Round Table
UPDATE inventory 
SET keywords = ARRAY['round', 'table', 'circular', 'tables']
WHERE item_name ILIKE '%round table%';

-- Example: Bounce House
UPDATE inventory 
SET keywords = ARRAY['bounce', 'house', 'bouncy', 'castle', 'inflatable', 'jumper']
WHERE item_name ILIKE '%bounce%';

-- Example: German Silver Items
UPDATE inventory 
SET keywords = ARRAY['german', 'jerman', 'jarman', 'silver', 'sylver', 'pooja', 'puja', 'items']
WHERE item_name ILIKE '%german%' OR item_name ILIKE '%silver%';

-- Example: Outdoor Tent
UPDATE inventory 
SET keywords = ARRAY['outdoor', 'tent', 'tents', 'canopy', 'shelter']
WHERE item_name ILIKE '%tent%';

-- Example: Backdrop Stand
UPDATE inventory 
SET keywords = ARRAY['backdrop', 'back drop', 'backdropp', 'stand', 'background']
WHERE item_name ILIKE '%backdrop%';

-- Example: Puja Cloths
UPDATE inventory 
SET keywords = ARRAY['puja', 'pooja', 'cloth', 'cloths', 'clothes', 'fabric']
WHERE item_name ILIKE '%cloth%';

-- Step 4: Create an index on item_name for faster searches (optional but recommended)
CREATE INDEX IF NOT EXISTS idx_inventory_item_name ON inventory USING gin (item_name gin_trgm_ops);

-- Step 5: Enable the pg_trgm extension for better fuzzy matching (if not already enabled)
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Step 6: Verify the setup
SELECT 
    item_name, 
    total_stock, 
    price_per_day,
    keywords
FROM inventory
ORDER BY item_name;

-- ============================================
-- EXPECTED OUTPUT
-- ============================================
-- You should see all your inventory items with:
-- 1. item_name: The name of the item
-- 2. total_stock: Number of items available
-- 3. price_per_day: Daily rental price
-- 4. keywords: Array of phonetic variations
--
-- Example output:
-- item_name          | total_stock | price_per_day | keywords
-- -------------------+-------------+---------------+------------------------------------------
-- Bounce House       | 1           | 50.00         | {bounce,house,bouncy,castle,inflatable}
-- Vratam Pita        | 5           | 15.00         | {vratam,pita,vratham,buddha,budda,vrat}
-- Puja Decoration Kit| 1           | 50.00         | {puja,pooja,decoration,kit,decor}
-- ...

-- ============================================
-- MANUAL ADDITIONS
-- ============================================
-- If you have custom items not covered above, add them manually:

-- Template:
-- UPDATE inventory 
-- SET keywords = ARRAY['keyword1', 'keyword2', 'phonetic_variation', 'common_mistake']
-- WHERE item_name = 'Your Item Name';

-- Example for a custom item:
-- UPDATE inventory 
-- SET keywords = ARRAY['custom', 'item', 'cusstom', 'itam']
-- WHERE item_name = 'Custom Item';
