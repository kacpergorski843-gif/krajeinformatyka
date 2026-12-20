-- Allow depleted inventory rows to remain as zero because usage and gift-opening history
-- reference their inventory IDs. Frontend hides zero-quantity rows; purchase upserts revive them.
alter table public.winter_fest_inventory
  drop constraint if exists winter_fest_inventory_quantity_check;
alter table public.winter_fest_inventory
  add constraint winter_fest_inventory_quantity_check check (quantity >= 0);
