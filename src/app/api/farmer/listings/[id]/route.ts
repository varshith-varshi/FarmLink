import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { listingFromDatabase, listingToDatabase } from "@/lib/listings";
import { jsonError } from "@/lib/validation";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
  try {
    const current = await getApiUser(["farmer"]);
    if (!current) return jsonError("Farmer authentication required.", 401);
    const { id } = await context.params;
    const supabase = await createClient();

    const { data: existing, error: existingError } = await supabase
      .from("produce_listings")
      .select("quantity")
      .eq("id", id)
      .eq("farmer_id", current.user.id)
      .maybeSingle();
    if (existingError) return jsonError(existingError.message, 400);
    if (!existing) return jsonError("Listing not found.", 404);

    const { data: acceptedQuotes, error: allocationError } = await supabase
      .from("quotations")
      .select("quantity")
      .eq("listing_id", id)
      .eq("status", "accepted");
    if (allocationError) return jsonError(allocationError.message, 400);
    const alreadyAllocated = (acceptedQuotes ?? []).reduce((sum, quote) => sum + Number(quote.quantity), 0);
    const payload = listingToDatabase(await request.json(), current.profile as unknown as Record<string, unknown>);
    if (payload.quantity < alreadyAllocated) {
      return jsonError("The new total quantity cannot be lower than the quantity already allocated to buyers.", 409);
    }

    const { data, error } = await supabase
      .from("produce_listings")
      .update(payload)
      .eq("id", id)
      .eq("farmer_id", current.user.id)
      .select("*")
      .single();
    if (error) return jsonError(error.message, 400);
    return NextResponse.json({ listing: listingFromDatabase(data as unknown as Record<string, unknown>) });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to update listing.", 400);
  }
}

export async function DELETE(_request: Request, context: Context) {
  try {
    const current = await getApiUser(["farmer"]);
    if (!current) return jsonError("Farmer authentication required.", 401);
    const { id } = await context.params;
    const supabase = await createClient();
    const { data: listing, error: listingError } = await supabase
      .from("produce_listings")
      .select("id,quantity")
      .eq("id", id)
      .eq("farmer_id", current.user.id)
      .maybeSingle();
    if (listingError) return jsonError(listingError.message, 400);
    if (!listing) return jsonError("Listing not found.", 404);
    const { data: acceptedQuotes, error: allocationError } = await supabase
      .from("quotations")
      .select("id")
      .eq("listing_id", id)
      .eq("status", "accepted");
    if (allocationError) return jsonError(allocationError.message, 400);
    if ((acceptedQuotes ?? []).length > 0) {
      return jsonError("This listing has accepted buyer quotations and cannot be deleted. Mark it paused or sold instead.", 409);
    }
    const { error } = await supabase
      .from("produce_listings")
      .delete()
      .eq("id", id)
      .eq("farmer_id", current.user.id);
    if (error) return jsonError(error.message, 400);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to delete listing.", 400);
  }
}
