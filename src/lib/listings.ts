import { parseListingPayload } from "./validation.ts";

export function listingFromDatabase(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    crop: String(row.crop ?? ""),
    variety: row.variety == null ? null : String(row.variety),
    quality_grade: row.quality_grade == null ? null : String(row.quality_grade),
    description: String(row.description ?? ""),
    cultivation_method: row.cultivation_method == null ? null : String(row.cultivation_method),
    harvest_date: row.harvest_date == null ? null : String(row.harvest_date),
    packaging: row.packaging == null ? null : String(row.packaging),
    shelf_life_days: row.shelf_life_days == null ? null : Number(row.shelf_life_days),
    quantity: Number(row.quantity ?? 0),
    unit: String(row.unit ?? "kg"),
    price_per_unit: Number(row.price_per_unit ?? 0),
    location: String(row.location ?? ""),
    image_url: row.image_url == null ? null : String(row.image_url),
    available_from: row.available_from == null ? null : String(row.available_from),
    available_until: row.available_until == null ? null : String(row.available_until),
    status: String(row.status),
    created_at: row.created_at == null ? undefined : String(row.created_at),
    updated_at: row.updated_at == null ? undefined : String(row.updated_at),
  };
}

export function listingToDatabase(input: unknown, _profile?: Record<string, unknown> | null) {
  void _profile;
  const parsed = parseListingPayload(input);
  return {
    crop: parsed.crop,
    variety: parsed.variety,
    quality_grade: parsed.quality_grade,
    description: parsed.description,
    cultivation_method: parsed.cultivation_method,
    harvest_date: parsed.harvest_date,
    packaging: parsed.packaging,
    shelf_life_days: parsed.shelf_life_days,
    quantity: parsed.quantity,
    unit: parsed.unit,
    price_per_unit: parsed.price_per_unit,
    location: parsed.location,
    available_from: parsed.available_from,
    available_until: parsed.available_until,
    status: parsed.status,
  };
}
