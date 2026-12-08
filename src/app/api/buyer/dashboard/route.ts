import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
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
    const current = await getApiUser(["buyer"]);
    if (!current) return NextResponse.json({ error: "Buyer authentication required." }, { status: 401 });

    const supabase = await createClient();
    const [listingResult, listingCountResult, requirementResult, quotationResult, orderResult] = await Promise.all([
      supabase.from("produce_listings")
        .select("id,crop_name,variety,grade,quantity_kg,available_quantity_kg,price_per_kg,district,state,status,created_at,updated_at")
        .eq("status", "active").order("created_at", { ascending: false }).limit(6),
      supabase.from("produce_listings").select("id", { count: "exact", head: true }).eq("status", "active"),
      supabase.from("buyer_requirements")
        .select("id,crop_name,quantity_kg,status,required_by,created_at")
        .eq("buyer_id", current.user.id).order("created_at", { ascending: false }),
      supabase.from("quotations")
        .select("id,listing_id,quantity_kg,price_per_kg,status,created_at,updated_at")
        .eq("buyer_id", current.user.id).order("created_at", { ascending: false }),
      supabase.from("orders")
        .select("id,order_number,status,total_quantity_kg,subtotal_inr,delivery_address,delivery_district,delivery_state,created_at,updated_at")
        .eq("buyer_id", current.user.id).order("updated_at", { ascending: false }),
    ]);

    const errors = Object.fromEntries([
      ["listings", listingResult.error?.message],
      ["listingCount", listingCountResult.error?.message],
      ["requirements", requirementResult.error?.message],
      ["quotations", quotationResult.error?.message],
      ["orders", orderResult.error?.message],
    ].filter(([, message]) => message));

    const quotations = quotationResult.data ?? [];
    const orders = (orderResult.data ?? []).map((order) => ({
      id: order.id,
      order_number: order.order_number,
      status: order.status,
      total_amount: Number(order.subtotal_inr),
      delivery_location: [order.delivery_address, order.delivery_district, order.delivery_state].filter(Boolean).join(", "),
      updated_at: order.updated_at,
    }));

    return NextResponse.json({
      profile: current.profile,
      listings: (listingResult.data ?? []).map((row) => listingForUi(row as unknown as Record<string, unknown>)),
      errors,
      metrics: {
        activeListings: listingCountResult.count ?? 0,
        openRequirements: (requirementResult.data ?? []).filter((item) => ["open", "matching", "quoted", "partially_fulfilled"].includes(item.status)).length,
        pendingQuotations: quotations.filter((item) => ["pending", "sent", "negotiating"].includes(item.status)).length,
        activeOrders: orders.filter((item) => ["pending_confirmation", "confirmed", "ready_for_pickup", "in_transit"].includes(item.status)).length,
      },
      activities: [
        ...quotations.slice(0, 4).map((item) => ({
          type: "quotation",
          title: "Quotation update",
          body: `Your quotation is ${item.status}.`,
          created_at: item.updated_at ?? item.created_at,
        })),
        ...orders.slice(0, 4).map((item) => ({
          type: "order",
          title: "Order update",
          body: `Order ${item.order_number ?? item.id.slice(0, 8)} is ${item.status.replaceAll("_", " ")}.`,
          created_at: item.updated_at,
        })),
      ].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5),
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unable to load buyer dashboard." }, { status: 500 });
  }
}
