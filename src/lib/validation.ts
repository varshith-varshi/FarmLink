export const listingStatuses = ["draft", "active", "paused", "sold"] as const;
export type ListingStatus = (typeof listingStatuses)[number];

export function parseListingPayload(input: unknown) {
  if (!input || typeof input !== "object") throw new Error("A listing payload is required.");
  const value = input as Record<string, unknown>;
  const crop = String(value.crop ?? "").trim();
  const quantity = Number(value.quantity);
  const price = Number(value.price_per_unit);
  const unit = String(value.unit ?? "").trim();
  const location = String(value.location ?? "").trim();
  const status = String(value.status ?? "draft") as ListingStatus;
  if (crop.length < 2 || crop.length > 100) throw new Error("Crop name must be between 2 and 100 characters.");
  if (!Number.isFinite(quantity) || quantity <= 0) throw new Error("Quantity must be greater than zero.");
  if (!Number.isFinite(price) || price < 0) throw new Error("Price must be zero or greater.");
  if (!unit || unit.length > 20) throw new Error("A valid unit is required.");
  if (!location || location.length > 160) throw new Error("Location is required.");
  if (!listingStatuses.includes(status)) throw new Error("Invalid listing status.");
  const availableFrom = value.available_from ? String(value.available_from) : null;
  const availableUntil = value.available_until ? String(value.available_until) : null;
  if (availableFrom && availableUntil && availableFrom > availableUntil) throw new Error("Available until must be after available from.");

  const description = String(value.description ?? "").trim();
  const packaging = String(value.packaging ?? "").trim();
  const cultivationMethod = String(value.cultivation_method ?? "").trim();
  const harvestDate = value.harvest_date ? String(value.harvest_date) : null;
  const shelfLifeDays = value.shelf_life_days == null || value.shelf_life_days === "" ? null : Number(value.shelf_life_days);
  const cultivationMethods = ["conventional", "natural", "organic", "integrated", "other"];
  if (description.length > 1000) throw new Error("Crop description must be 1,000 characters or fewer.");
  if (packaging.length > 120) throw new Error("Packaging details must be 120 characters or fewer.");
  if (cultivationMethod && !cultivationMethods.includes(cultivationMethod)) throw new Error("Choose a valid cultivation method.");
  const parsedHarvestDate = harvestDate ? new Date(harvestDate + "T00:00:00.000Z") : null;
  if (harvestDate && (!/^\d{4}-\d{2}-\d{2}$/.test(harvestDate) || Number.isNaN(parsedHarvestDate?.getTime()) || parsedHarvestDate?.toISOString().slice(0, 10) !== harvestDate)) {
    throw new Error("Enter a valid harvest date.");
  }
  if (shelfLifeDays !== null && (!Number.isInteger(shelfLifeDays) || shelfLifeDays < 1 || shelfLifeDays > 365)) {
    throw new Error("Expected shelf life must be between 1 and 365 days.");
  }
  return {
    crop,
    variety: String(value.variety ?? "").trim() || null,
    quality_grade: String(value.quality_grade ?? "").trim() || null,
    description,
    cultivation_method: cultivationMethod || null,
    harvest_date: harvestDate,
    packaging: packaging || null,
    shelf_life_days: shelfLifeDays,
    quantity,
    unit,
    price_per_unit: price,
    location,
    available_from: availableFrom,
    available_until: availableUntil,
    status,
  };
}

export function jsonError(message: string, status = 400) { return Response.json({ error: message }, { status }); }
