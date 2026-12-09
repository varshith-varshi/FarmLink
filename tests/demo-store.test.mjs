import test from "node:test";
import assert from "node:assert/strict";

const values = new Map();
const listeners = new Map();

class TestCustomEvent {
  constructor(type) { this.type = type; }
}

globalThis.CustomEvent = TestCustomEvent;
globalThis.window = {
  localStorage: {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
    clear() { values.clear(); },
  },
  addEventListener(type, listener) {
    const items = listeners.get(type) ?? new Set();
    items.add(listener);
    listeners.set(type, items);
  },
  removeEventListener(type, listener) {
    listeners.get(type)?.delete(listener);
  },
  dispatchEvent(event) {
    for (const listener of listeners.get(event.type) ?? []) listener(event);
    return true;
  },
};

const store = await import("../src/lib/demo-store.ts");

test("farmers publish active listings which buyers can read", () => {
  store.resetDemoStore();
  let updates = 0;
  const unsubscribe = store.subscribeDemoStore(() => { updates += 1; });
  const listing = store.saveDemoListing({
    crop: "Tomato",
    variety: "Hybrid",
    grade: "A",
    location: "Kolar, Karnataka",
    quantity: 100,
    unit: "kg",
    pricePerUnit: 30,
  });
  const current = store.readDemoStore();
  assert.equal(current.listings.length, 1);
  assert.equal(current.listings[0].id, listing.id);
  assert.equal(current.listings[0].status, "active");
  assert.equal(updates, 1);
  unsubscribe();
});

test("editing preserves the listing identity and status", () => {
  store.resetDemoStore();
  const listing = store.saveDemoListing({
    crop: "Tomato", variety: "", grade: "A", location: "Kolar",
    quantity: 100, unit: "kg", pricePerUnit: 30,
  });
  store.setDemoListingStatus(listing.id, "paused");
  const updated = store.saveDemoListing({
    crop: "Tomato", variety: "Hybrid", grade: "A", location: "Kolar",
    quantity: 120, unit: "kg", pricePerUnit: 32,
  }, listing.id);
  assert.equal(updated.id, listing.id);
  assert.equal(updated.status, "paused");
  assert.equal(updated.quantity, 120);
});

test("buyer quotation requests are shared and can be updated by the farmer", () => {
  store.resetDemoStore();
  const listing = store.saveDemoListing({
    crop: "Mango", variety: "Alphonso", grade: "A", location: "Kolar",
    quantity: 80, unit: "kg", pricePerUnit: 120,
  });
  const quote = store.createDemoQuote({
    listingId: listing.id,
    crop: listing.crop,
    farmerName: "Demo Farmer",
    buyerName: "Demo Buyer",
    quantity: 20,
    unit: "kg",
    proposedPrice: 115,
    message: "Need delivery next week.",
  });
  assert.equal(store.readDemoStore().quotes.length, 1);
  store.setDemoQuoteStatus(quote.id, "accepted");
  assert.equal(store.readDemoStore().quotes[0].status, "accepted");
});

test("paused or deleted products cannot receive new quotes", () => {
  store.resetDemoStore();
  const listing = store.saveDemoListing({
    crop: "Onion", variety: "", grade: "B", location: "Bengaluru",
    quantity: 50, unit: "kg", pricePerUnit: 25,
  });
  store.setDemoListingStatus(listing.id, "paused");
  assert.throws(() => store.createDemoQuote({
    listingId: listing.id, crop: listing.crop, farmerName: "Farmer",
    buyerName: "Buyer", quantity: 10, unit: "kg", proposedPrice: 25, message: "",
  }), /no longer available/i);
  store.setDemoListingStatus(listing.id, "active");
  store.createDemoQuote({
    listingId: listing.id, crop: listing.crop, farmerName: "Farmer",
    buyerName: "Buyer", quantity: 10, unit: "kg", proposedPrice: 25, message: "",
  });
  store.deleteDemoListing(listing.id);
  assert.equal(store.readDemoStore().listings.length, 0);
  assert.equal(store.readDemoStore().quotes.length, 0);
});

test("invalid listing values are rejected before saving", () => {
  store.resetDemoStore();
  assert.throws(() => store.saveDemoListing({
    crop: "  ", variety: "", grade: "A", location: "Kolar",
    quantity: 10, unit: "kg", pricePerUnit: 10,
  }), /crop name and location are required/i);
  assert.throws(() => store.saveDemoListing({
    crop: "Tomato", variety: "", grade: "A", location: "Kolar",
    quantity: 0, unit: "kg", pricePerUnit: 10,
  }), /quantity must be greater than zero/i);
});

test("accepted quotations become orders and reserve the farmer's stock", () => {
  store.resetDemoStore();
  const listing = store.saveDemoListing({
    crop: "Potato", variety: "Local", grade: "A", location: "Hassan, Karnataka",
    quantity: 60, unit: "kg", pricePerUnit: 24,
  });
  const quote = store.createDemoQuote({
    listingId: listing.id,
    crop: listing.crop,
    farmerName: "Demo Farmer",
    buyerName: "Demo Buyer",
    quantity: 20,
    unit: "kg",
    proposedPrice: 23,
    message: "",
  });
  store.setDemoQuoteStatus(quote.id, "accepted");
  const order = store.createDemoOrder(quote.id, "Bengaluru");
  const current = store.readDemoStore();
  assert.equal(current.orders[0].id, order.id);
  assert.equal(current.orders[0].totalAmount, 460);
  assert.equal(current.listings[0].quantity, 40);
  assert.throws(() => store.createDemoOrder(quote.id, "Bengaluru"), /already has an order/i);
});

test("buyers can publish and close sourcing requirements", () => {
  store.resetDemoStore();
  const requirement = store.createDemoRequirement({
    crop: "Onion",
    quantity: 500,
    unit: "kg",
    targetPrice: 22,
    location: "Mysuru, Karnataka",
    message: "Grade A preferred",
  });
  assert.equal(store.readDemoStore().requirements[0].crop, "Onion");
  store.setDemoRequirementStatus(requirement.id, "closed");
  assert.equal(store.readDemoStore().requirements[0].status, "closed");
});

test("crop photos persist with farmer listings and remain attached when editing details", () => {
  store.resetDemoStore();
  const photo = "data:image/jpeg;base64,ZmFybWxpbms=";
  const listing = store.saveDemoListing({
    crop: "Mango", variety: "Alphonso", grade: "A", location: "Ratnagiri",
    quantity: 40, unit: "kg", pricePerUnit: 150, imageDataUrl: photo,
  });
  assert.equal(store.readDemoStore().listings[0].imageDataUrl, photo);
  const updated = store.saveDemoListing({
    crop: "Mango", variety: "Alphonso", grade: "A", location: "Ratnagiri",
    quantity: 35, unit: "kg", pricePerUnit: 155,
  }, listing.id);
  assert.equal(updated.imageDataUrl, photo);
  assert.equal(store.readDemoStore().listings[0].imageDataUrl, photo);
});

test("demo marketplace seeds six active sample listings with local crop photos once", () => {
  store.resetDemoStore();
  store.ensureDemoListingsSeeded();
  const samples = store.readDemoStore().listings.filter((item) => item.isSampleData);
  assert.equal(samples.length, 6);
  assert.ok(samples.every((item) => item.status === "active"));
  assert.ok(samples.every((item) => item.imageDataUrl?.startsWith("/demo-listings/")));
  store.ensureDemoListingsSeeded();
  assert.equal(store.readDemoStore().listings.filter((item) => item.isSampleData).length, 6);
});

test("crop details persist from farmer listings and remain attached when editing", () => {
  store.resetDemoStore();
  const listing = store.saveDemoListing({
    crop: "Tomato",
    variety: "Hybrid",
    grade: "A",
    location: "Kolar, Karnataka",
    quantity: 100,
    unit: "kg",
    pricePerUnit: 30,
    description: "Firm, freshly harvested tomatoes.",
    cultivationMethod: "integrated",
    harvestDate: "2026-12-08",
    packaging: "20 kg ventilated crates",
    shelfLifeDays: 5,
  });
  assert.equal(listing.description, "Firm, freshly harvested tomatoes.");
  assert.equal(listing.cultivationMethod, "integrated");
  assert.equal(listing.harvestDate, "2026-12-08");
  assert.equal(listing.packaging, "20 kg ventilated crates");
  assert.equal(listing.shelfLifeDays, 5);

  const updated = store.saveDemoListing({
    crop: "Tomato", variety: "Hybrid", grade: "A", location: "Kolar, Karnataka",
    quantity: 90, unit: "kg", pricePerUnit: 32,
  }, listing.id);
  assert.equal(updated.description, listing.description);
  assert.equal(updated.cultivationMethod, listing.cultivationMethod);
  assert.equal(updated.harvestDate, listing.harvestDate);
  assert.equal(updated.packaging, listing.packaging);
  assert.equal(updated.shelfLifeDays, listing.shelfLifeDays);
});

test("backfills additional details on previously seeded demo crop listings", () => {
  window.localStorage.clear();
  store.resetDemoStore();
  store.ensureDemoListingsSeeded();

  const current = store.readDemoStore();
  const legacyListings = current.listings.map((item) => item.id === "sample-tomato-kolar"
    ? { ...item, description: "", cultivationMethod: "", harvestDate: "", packaging: "", shelfLifeDays: null }
    : item);
  window.localStorage.setItem("farmlink.demo.v1", JSON.stringify({ ...current, listings: legacyListings }));
  window.localStorage.removeItem("farmlink.demo.sample-crop-details.v1");
  window.localStorage.setItem("farmlink.demo.sample-listings.v1", "true");

  store.ensureDemoListingsSeeded();
  const tomato = store.readDemoStore().listings.find((item) => item.id === "sample-tomato-kolar");
  assert.ok(tomato.description.length > 0);
  assert.equal(tomato.cultivationMethod, "integrated");
  assert.ok(tomato.harvestDate);
  assert.equal(tomato.packaging, "20 kg ventilated crates");
  assert.equal(tomato.shelfLifeDays, 5);
});

test("availability dates persist in demo listings and remain attached when edited", () => {
  store.resetDemoStore();
  const listing = store.saveDemoListing({
    crop: "Tomato", variety: "Hybrid", grade: "A", location: "Kolar",
    quantity: 100, unit: "kg", pricePerUnit: 30,
    availableFrom: "2026-12-10", availableUntil: "2026-12-20",
  });
  assert.equal(store.readDemoStore().listings[0].availableFrom, "2026-12-10");
  assert.equal(store.readDemoStore().listings[0].availableUntil, "2026-12-20");

  const updated = store.saveDemoListing({
    crop: "Tomato", variety: "Hybrid", grade: "A", location: "Kolar",
    quantity: 120, unit: "kg", pricePerUnit: 32,
  }, listing.id);
  assert.equal(updated.availableFrom, "2026-12-10");
  assert.equal(updated.availableUntil, "2026-12-20");
});
