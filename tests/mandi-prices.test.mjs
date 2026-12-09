import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeAgmarknetRows,
  selectComparableReports,
  shouldPreferStateReports,
  summarizeAgmarknetReports,
  buildAgmarknetHistory,
} from "../src/lib/agmarknet.ts";

const raw = [
  { date: "2026-12-08", state: "Karnataka", district: "Kolar", market: "Bangarpet APMC", commodity: "Tomato", variety: "Tomato", grade: "Local", min_price: 1200, max_price: 1800, modal_price: 1500 },
  { date: "2026-12-08", state: "Karnataka", district: "Kolar", market: "Kolar APMC", commodity: "Tomato", variety: "Tomato", grade: "Local", min_price: 300, max_price: 1860, modal_price: 930 },
  { date: "2026-12-08", state: "Karnataka", district: "Kolar", market: "Srinivasapur APMC", commodity: "Tomato", variety: "Tomato", grade: "Local", min_price: 467, max_price: 1533, modal_price: 933 },
];

const input = {
  crop: "tomato",
  variety: "Hybrid",
  grade: "A",
  district: "Kolar",
  state: "Karnataka",
  quantityKg: 500,
  proposedPricePerKg: 50,
};

const rows = normalizeAgmarknetRows(raw, "Tomato", "Karnataka", "Kolar");

test("normalizes and validates external AGMARKNET rows", () => {
  assert.equal(rows.length, 3);
  assert.equal(normalizeAgmarknetRows(raw, "Onion", "Karnataka", "Kolar").length, 0);
  assert.equal(normalizeAgmarknetRows(raw, "Tomato", "Tamil Nadu", "Kolar").length, 0);
});

test("converts source ₹/quintal prices to ₹/kg and summarizes modal prices", () => {
  const stats = summarizeAgmarknetReports(rows);
  assert.equal(stats.count, 3);
  assert.equal(stats.median, 9.33);
  assert.equal(stats.average, 11.21);
  assert.equal(stats.modalMin, 9.3);
  assert.equal(stats.modalMax, 15);
  assert.equal(stats.min, 3);
  assert.equal(stats.max, 18.6);
});

test("uses crop-level reports when external variety and grade labels do not match", () => {
  const selected = selectComparableReports(rows, input);
  assert.equal(selected.tier, "crop");
  assert.equal(selected.rows.length, 3);
});

test("retains low sample counts without pretending they are sufficient", () => {
  const selected = selectComparableReports(rows.slice(0, 2), input);
  assert.equal(selected.rows.length, 2);
  assert.ok(selected.rows.length < 3);
});

test("shows a 30-day trend only when real reports span multiple dates", () => {
  const day2 = rows.map((row) => ({ ...row, date: "2026-12-01", modalPricePerQuintal: 1400 }));
  const day3 = rows.map((row) => ({ ...row, date: "2026-11-24", modalPricePerQuintal: 1600 }));
  const history = buildAgmarknetHistory(rows, [day2, day3]);
  assert.equal(history.sufficient, true);
  assert.equal(history.recordCount, 9);
  assert.equal(history.points.length, 3);
  assert.ok(history.movementPct !== null);
});

test("falls back to available state reports when the requested district has none", () => {
  const districtSelection = selectComparableReports([], input);
  const stateRows = normalizeAgmarknetRows([
    { date: "2026-12-09", state: "Karnataka", district: "Bengaluru Rural", market: "Doddaballapur APMC", commodity: "Tomato", variety: "Tomato", grade: "Medium", min_price: 1400, max_price: 1800, modal_price: 1600 },
  ], "Tomato", "Karnataka");
  const stateSelection = selectComparableReports(stateRows, input);
  assert.equal(stateSelection.rows.length, 1);
  assert.equal(shouldPreferStateReports(districtSelection, stateSelection, "grade"), true);
  assert.equal(shouldPreferStateReports(stateSelection, districtSelection, "grade"), false);
});
