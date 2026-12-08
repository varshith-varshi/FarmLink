import { parseListingPayload } from "@/lib/validation";

const UNIT_TO_KG: Record<string, number> = {
  kg: 1,
  kilogram: 1,
  kilograms: 1,
  quintal: 100,
  quintals: 100,
  qtl: 100,
  mt: 1000,
  tonne: 1000,
  tonnes: 1000,
  ton: 1000,
  tons: 1000,
};

export function listingFromDatabase(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    crop: String(row.crop_name ?? ""),
    variety: row.variety == null ? null : String(row.variety),
    quality_grade: row.grade == null ? null : String(row.grade),
    quantity: Number(row.quantity_kg ?? row.available_quantity_kg ?? 0),
    unit: "kg",
    price_per_unit: Number(row.price_per_kg ?? 0),
    location: [row.district, row.state].filter(Boolean).map(String).join(", "),
    available_from: row.available_from == null ? null : String(row.available_from),
    available_until: row.available_until == null ? null : String(row.available_until),
    status: String(row.status),
    created_at: row.created_at == null ? undefined : String(row.created_at),
    updated_at: row.updated_at == null ? undefined : String(row.updated_at),
  };
}

export function listingToDatabase(input: unknown, profile?: Record<string, unknown> | null) {
  const parsed = parseListingPayload(input);
  const factor = UNIT_TO_KG[parsed.unit.toLowerCase()];
  if (!factor) {
    throw new Error("Use kg, quintal or MT as the listing quantity unit.");
  }

  const locationParts = parsed.location.split(",").map((part) => part.trim()).filter(Boolean);
  const district = locationParts[0] ?? String(profile?.district ?? profile?.city ?? "").trim();
  const state = locationParts.slice(1).join(", ") || String(profile?.state ?? "Karnataka").trim();
  if (!district) {
    throw new Error("Enter the listing district in the location field.");
  }
  if (!state) {
    throw new Error("Enter the listing state in the location field.");
  }

  const quantityKg = Math.round(parsed.quantity * factor * 100) / 100;
  const pricePerKg = Math.round((parsed.price_per_unit / factor) * 10000) / 10000;
  const today = new Date().toISOString().slice(0, 10);

  return {
    crop_name: parsed.crop,
    variety: parsed.variety,
    grade: parsed.quality_grade,
    quantity_kg: quantityKg,
    available_quantity_kg: quantityKg,
    price_per_kg: pricePerKg,
    district,
    state,
    available_from: parsed.available_from || today,
    available_until: parsed.available_until,
    status: parsed.status,
  };
}
