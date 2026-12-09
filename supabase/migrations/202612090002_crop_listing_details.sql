-- Farmer-provided crop details shown to buyers.
alter table public.produce_listings
  add column if not exists description text not null default '',
  add column if not exists cultivation_method text,
  add column if not exists harvest_date date,
  add column if not exists packaging text,
  add column if not exists shelf_life_days integer;

alter table public.produce_listings
  drop constraint if exists produce_listings_cultivation_method_check,
  add constraint produce_listings_cultivation_method_check
    check (cultivation_method is null or cultivation_method in ('conventional', 'natural', 'organic', 'integrated', 'other')),
  drop constraint if exists produce_listings_shelf_life_days_check,
  add constraint produce_listings_shelf_life_days_check
    check (shelf_life_days is null or shelf_life_days between 1 and 365),
  drop constraint if exists produce_listings_description_length_check,
  add constraint produce_listings_description_length_check
    check (char_length(description) <= 1000),
  drop constraint if exists produce_listings_packaging_length_check,
  add constraint produce_listings_packaging_length_check
    check (packaging is null or char_length(packaging) <= 120);
