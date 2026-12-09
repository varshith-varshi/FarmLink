import test from "node:test";
import assert from "node:assert/strict";
import { parseListingPayload } from "../src/lib/validation.ts";

const base = {
  crop: "Tomato",
  variety: "Hybrid",
  quality_grade: "A",
  quantity: 100,
  unit: "kg",
  price_per_unit: 30,
  location: "Kolar, Karnataka",
  status: "active",
};

test("accepts and normalizes farmer-provided crop details", () => {
  const listing = parseListingPayload({
    ...base,
    description: "Firm, fresh tomatoes for retail.",
    cultivation_method: "integrated",
    harvest_date: "2026-12-08",
    packaging: "20 kg ventilated crates",
    shelf_life_days: "5",
  });

  assert.equal(listing.description, "Firm, fresh tomatoes for retail.");
  assert.equal(listing.cultivation_method, "integrated");
  assert.equal(listing.harvest_date, "2026-12-08");
  assert.equal(listing.packaging, "20 kg ventilated crates");
  assert.equal(listing.shelf_life_days, 5);
});

test("leaves optional crop details empty when farmer does not supply them", () => {
  const listing = parseListingPayload(base);
  assert.equal(listing.description, "");
  assert.equal(listing.cultivation_method, null);
  assert.equal(listing.harvest_date, null);
  assert.equal(listing.packaging, null);
  assert.equal(listing.shelf_life_days, null);
});

test("rejects invalid cultivation methods, dates and shelf life", () => {
  assert.throws(() => parseListingPayload({ ...base, cultivation_method: "certified-organic" }), /cultivation method/i);
  assert.throws(() => parseListingPayload({ ...base, harvest_date: "2026-13-45" }), /harvest date/i);
  assert.throws(() => parseListingPayload({ ...base, shelf_life_days: 0 }), /shelf life/i);
  assert.throws(() => parseListingPayload({ ...base, shelf_life_days: 366 }), /shelf life/i);
});

test("enforces crop description and packaging length limits", () => {
  assert.throws(() => parseListingPayload({ ...base, description: "x".repeat(1001) }), /description/i);
  assert.throws(() => parseListingPayload({ ...base, packaging: "x".repeat(121) }), /packaging/i);
});
