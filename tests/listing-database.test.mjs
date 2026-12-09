import test from "node:test";
import assert from "node:assert/strict";
import { listingFromDatabase, listingToDatabase } from "../src/lib/listings.ts";

test("maps farmer crop details into the actual produce_listings columns", () => {
  const row = listingToDatabase({
    crop: "Tomato",
    variety: "Hybrid",
    quality_grade: "A",
    description: "Firm tomatoes for retail.",
    cultivation_method: "integrated",
    harvest_date: "2026-12-08",
    packaging: "20 kg ventilated crates",
    shelf_life_days: 5,
    quantity: 100,
    unit: "kg",
    price_per_unit: 30,
    location: "Kolar, Karnataka",
    status: "active",
  });

  assert.equal(row.crop, "Tomato");
  assert.equal(row.quality_grade, "A");
  assert.equal(row.description, "Firm tomatoes for retail.");
  assert.equal(row.cultivation_method, "integrated");
  assert.equal(row.harvest_date, "2026-12-08");
  assert.equal(row.packaging, "20 kg ventilated crates");
  assert.equal(row.shelf_life_days, 5);
  assert.equal(row.quantity, 100);
  assert.equal(row.unit, "kg");
  assert.equal(row.price_per_unit, 30);
  assert.equal("crop_name" in row, false);
  assert.equal("quantity_kg" in row, false);
});

test("maps saved database crop details back to farmer and buyer listing fields", () => {
  const listing = listingFromDatabase({
    id: "listing-1",
    crop: "Tomato",
    variety: "Hybrid",
    quality_grade: "A",
    description: "Firm tomatoes for retail.",
    cultivation_method: "integrated",
    harvest_date: "2026-12-08",
    packaging: "20 kg ventilated crates",
    shelf_life_days: 5,
    quantity: "100",
    unit: "kg",
    price_per_unit: "30",
    location: "Kolar, Karnataka",
    status: "active",
  });

  assert.equal(listing.description, "Firm tomatoes for retail.");
  assert.equal(listing.cultivation_method, "integrated");
  assert.equal(listing.harvest_date, "2026-12-08");
  assert.equal(listing.packaging, "20 kg ventilated crates");
  assert.equal(listing.shelf_life_days, 5);
});
