import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const listingForUi = (row: Record<string, unknown>) => ({
  id: row.id,
  crop: row.crop_name,
  variety: row.variety ?? null,
  quality_grade: row.grade ?? null,
  quantity: Number(row.available_quantity_kg ?? row.quantity_kg ?? 0),
  unit: "kg",
  price_per_unit: Number(row.price_per_kg ?? 0),
  location: [row.district, row.state].filter(Boolean).join(", "),
  status: row.status,
  created_at: row.created_at,
  updated_at: row.updated_at,
});

export async function GET() {
  try {
    const current = await getCurrentUser();
    if (!current) return NextResponse.json({ error: "Farmer authentication required." }, { status: 401 });
    if (current.profileError) return NextResponse.json({ error: "Unable to read the authenticated profile.", details: current.profileError.message }, { status: 503 });
    if (!current.profile || current.profile.role !== "farmer") return NextResponse.json({ error: "Farmer authentication required." }, { status: 403 });

    const supabase = await createClient();
    const userId = current.user.id;
    const [listingResult, quotationResult, allocationResult] = await Promise.all([
      supabase.from("produce_listings")
        .select("id,crop_name,variety,grade,quantity_kg,available_quantity_kg,price_per_kg,district,state,status,created_at,updated_at")
        .eq("farmer_id", userId).order("updated_at", { ascending: false }),
      supabase.from("quotations")
        .select("id,listing_id,buyer_id,quantity_kg,price_per_kg,status,created_at,updated_at,message,listing:produce_listings!quotations_listing_id_fkey(crop_name)")
        .eq("farmer_id", userId).order("created_at", { ascending: false }),
      supabase.from("supplier_allocations")
        .select("id,order_id,listing_id,quantity_kg,price_per_kg,status,updated_at,order:orders!supplier_allocations_order_id_fkey(id,order_number,status,subtotal_inr,delivery_address,delivery_district,delivery_state,updated_at)")
        .eq("farmer_id", userId).order("updated_at", { ascending: false }),
    ]);

    if (listingResult.error || quotationResult.error || allocationResult.error) {
      throw new Error(listingResult.error?.message ?? quotationResult.error?.message ?? allocationResult.error?.message ?? "Unable to load dashboard data.");
    }

    const quotations = quotationResult.data ?? [];
    const buyerIds = [...new Set(quotations.map((item) => item.buyer_id))];
    const buyerProfilesResult = buyerIds.length
      ? await supabase.from("buyer_profiles").select("user_id,business_name").in("user_id", buyerIds)
      : { data: [], error: null };
    if (buyerProfilesResult.error) console.warn("Buyer display names unavailable", buyerProfilesResult.error.message);
    const buyerNames = new Map((buyerProfilesResult.data ?? []).map((item) => [item.user_id, item.business_name]));

    const incoming = quotations.map((item) => {
      const listing = Array.isArray(item.listing) ? item.listing[0] : item.listing;
      return {
        id: item.id,
        status: item.status,
        created_at: item.created_at,
        updated_at: item.updated_at,
        buyer_name: buyerNames.get(item.buyer_id) ?? "A buyer",
        crop: listing?.crop_name ?? "produce",
      };
    });

    const ownedOrders = (allocationResult.data ?? []).map((allocation) => {
      const order = Array.isArray(allocation.order) ? allocation.order[0] : allocation.order;
      if (!order) return null;
      return {
        id: order.id,
        order_number: order.order_number,
        status: order.status,
        total_amount: Number(order.subtotal_inr),
        delivery_location: [order.delivery_address, order.delivery_district, order.delivery_state].filter(Boolean).join(", "),
        updated_at: order.updated_at ?? allocation.updated_at,
      };
    }).filter((order): order is NonNullable<typeof order> => Boolean(order));

    const ownedListings = (listingResult.data ?? []).map((row) => listingForUi(row as unknown as Record<string, unknown>));
    const activities = [
      ...incoming.slice(0, 5).map((item) => ({
        type: "enquiry",
        title: "Buyer quotation received",
        body: `${item.buyer_name} requested ${item.crop}.`,
        created_at: item.created_at,
      })),
      ...ownedOrders.slice(0, 5).map((item) => ({
        type: "order",
        title: `Order ${item.status.replaceAll("_", " ")}`,
        body: `Order ${item.order_number ?? item.id.slice(0, 8)} is headed to ${item.delivery_location}.`,
        created_at: item.updated_at,
      })),
    ].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5);

    return NextResponse.json({
      profile: current.profile,
      metrics: {
        activeListings: ownedListings.filter((item) => item.status === "active").length,
        availableQuantity: ownedListings.filter((item) => item.status === "active").reduce((sum, item) => sum + item.quantity, 0) / 1000,
        incomingEnquiries: incoming.filter((item) => ["pending", "sent", "negotiating"].includes(item.status)).length,
        pendingOrders: ownedOrders.filter((item) => ["pending_confirmation", "confirmed", "ready_for_pickup", "in_transit"].includes(item.status)).length,
      },
      listings: ownedListings,
      orders: ownedOrders,
      activities,
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to load dashboard." }, { status: 500 });
  }
}
