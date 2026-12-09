import test from "node:test";
import assert from "node:assert/strict";
import { extractKannadaListing, nextKannadaListingQuestion } from "../src/lib/kannada-listing.ts";

test("extracts crop, Kannada number words, unit, price and Kolar from spoken Kannada", () => {
  const parsed = extractKannadaListing(
    "ನಾನು ಇನ್ನೂರ ಕೆಜಿ tomato ಮಾರಾಟ ಮಾಡಲು ಬಯಸುತ್ತೇನೆ ಒಂದು ಕೆಜಿಗೆ ಇಪ್ಪತ್ತೈದು ರೂಪಾಯಿ ಬೆಲೆ ಇಡಲು ಬಯಸುತ್ತೇನೆ ನನ್ನ ಬೆಳೆ ಕೋಲಾರದಲ್ಲಿದೆ",
  );

  assert.equal(parsed.crop, "tomato");
  assert.equal(parsed.quantity, 200);
  assert.equal(parsed.unit, "kg");
  assert.equal(parsed.price_per_unit, 25);
  assert.equal(parsed.location, "Kolar");
});

test("extracts crop variety, grade, cultivation method and shelf life", () => {
  const parsed = extractKannadaListing(
    "ಆಲ್ಫೋನ್ಸೋ ಮಾವು ಗ್ರೇಡ್ A ಸಾವಯವ ವಿಧಾನದಲ್ಲಿ ಬೆಳೆದಿದೆ ಮತ್ತು ಐದು ದಿನ ತಾಜಾ ಇರುತ್ತದೆ",
  );

  assert.equal(parsed.crop, "mango");
  assert.equal(parsed.variety, "Alphonso");
  assert.equal(parsed.quality_grade, "A");
  assert.equal(parsed.cultivation_method, "organic");
  assert.equal(parsed.shelf_life_days, 5);
});

test("does not mistake the one-kilogram price basis for the listing quantity", () => {
  const parsed = extractKannadaListing("ಒಂದು ಕೆಜಿಗೆ ಇಪ್ಪತ್ತೈದು ರೂಪಾಯಿ ಬೆಲೆ");

  assert.equal(parsed.quantity, undefined);
  assert.equal(parsed.unit, "kg");
  assert.equal(parsed.price_per_unit, 25);
});

test("understands explicit Kannada corrections to quantity", () => {
  const parsed = extractKannadaListing("ಪ್ರಮಾಣ 400 ಕೆಜಿ ಮಾಡಿ");
  assert.equal(parsed.quantity, 400);
  assert.equal(parsed.unit, "kg");
});

test("asks only for the first missing field and uses the listing's unit in the price question", () => {
  const draft = {
    crop: "tomato",
    variety: "Hybrid",
    quality_grade: "A",
    quantity: 200,
    unit: "quintal",
    location: "Kolar",
  };
  assert.equal(nextKannadaListingQuestion(draft), "ಒಂದು ಕ್ವಿಂಟಾಲ್‌ಗೆ ಎಷ್ಟು ರೂಪಾಯಿ ಬೆಲೆ ನಿರೀಕ್ಷಿಸುತ್ತೀರಿ?");
});

test("does not treat 'one kg' in a per-kilogram price phrase as listing quantity", () => {
  const parsed = extractKannadaListing(
    "ನಾನು ಇನ್ನೂರ kg tomato ಮಾರಾಟ ಮಾಡಲು ಬಯಸುತ್ತೇನೆ ಒಂದು kg ಗೆ ಇಪ್ಪತ್ತೈದು ರೂಪಾಯಿ ಬೆಲೆ ಇಡಲು ಬಯಸುತ್ತೇನೆ",
  );
  assert.equal(parsed.quantity, 200);
  assert.equal(parsed.unit, "kg");
  assert.equal(parsed.price_per_unit, 25);
});
