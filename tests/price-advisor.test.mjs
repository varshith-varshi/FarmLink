import test from "node:test";
import assert from "node:assert/strict";
import { analyzePrice } from "../src/lib/price-advisor.ts";

const now = new Date("2026-12-08T12:00:00.000Z");
const row = (id, price, district = "Kolar", day = 1) => ({
  id,
  crop_name: "Tomato",
  variety: "Hybrid",
  grade: "A",
  quantity_kg: 500,
  available_quantity_kg: 400,
  price_per_kg: price,
  district,
  state: "Karnataka",
  status: "active",
  created_at: new Date(Date.UTC(2026, 11, day)).toISOString(),
});
const input = {
  crop: "tomato",
  variety: "Hybrid",
  grade: "A",
  district: "Kolar",
  state: "Karnataka",
  quantityKg: 250,
  proposedPricePerKg: 31,
};

test("uses the median and configured classification bands", () => {
  const result = analyzePrice([
    row("a", 20), row("b", 30), row("c", 40), row("d", 50), row("e", 60),
  ], input, {}, now);

  assert.equal(result.sufficient, true);
  assert.equal(result.scope, "district");
  assert.equal(result.statistics.median, 40);
  assert.equal(result.statistics.average, 40);
  assert.equal(result.classification, "Below Market");
  assert.equal(result.priceDifferencePct, -22.5);
  assert.equal(result.recommendations.competitive, 40);
  assert.equal(result.recommendations.premium, 44);
  assert.equal(result.recommendations.quickSale, 38);
});

test("expands from district to same state when local data is insufficient", () => {
  const result = analyzePrice([
    row("local-1", 30),
    row("local-2", 32),
    row("state-1", 33, "Mysuru"),
    row("state-2", 34, "Mandya"),
    row("state-3", 35, "Bengaluru Rural"),
  ], input, {}, now);

  assert.equal(result.sufficient, true);
  assert.equal(result.scope, "state");
  assert.equal(result.count, 5);
  assert.equal(result.scopeLabel, "Karnataka");
});

test("withholds all market recommendations below three comparables", () => {
  const result = analyzePrice([row("one", 29), row("two", 31)], input, {}, now);

  assert.equal(result.sufficient, false);
  assert.equal(result.count, 2);
  assert.equal(result.recommendations, null);
  assert.equal(result.classification, null);
  assert.match(result.explanation, /At least 3/);
});

test("returns no benchmark when there are no real comparable rows", () => {
  const result = analyzePrice([], input, {}, now);

  assert.equal(result.count, 0);
  assert.equal(result.statistics, null);
  assert.equal(result.recommendations, null);
  assert.equal(result.history.sufficient, false);
});

test("builds 30-day history only from actual dated listing rows", () => {
  const rows = [
    { ...row("h1", 20), created_at: "2026-11-10T10:00:00.000Z" },
    { ...row("h2", 22), created_at: "2026-11-12T10:00:00.000Z" },
    { ...row("h3", 24), created_at: "2026-11-18T10:00:00.000Z" },
    { ...row("h4", 26), created_at: "2026-11-20T10:00:00.000Z" },
    { ...row("h5", 28), created_at: "2026-11-25T10:00:00.000Z" },
    { ...row("h6", 30), created_at: "2026-12-03T10:00:00.000Z" },
  ];
  const result = analyzePrice(rows, input, {}, now);

  assert.equal(result.history.sufficient, true);
  assert.equal(result.history.recordCount, 6);
  assert.ok(result.history.points.length >= 2);
  assert.ok(result.history.movementPct !== null);
});
