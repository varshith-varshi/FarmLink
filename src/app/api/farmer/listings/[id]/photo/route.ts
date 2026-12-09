import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { jsonError } from "@/lib/validation";


type Context = { params: Promise<{ id: string }> };

const allowedTypes: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export async function POST(request: Request, context: Context) {
  try {
    const current = await getApiUser(["farmer"]);
    if (!current) return jsonError("Farmer authentication required.", 401);

    const { id } = await context.params;
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) return jsonError("Choose a crop photo to upload.");
    const extension = allowedTypes[file.type];
    if (!extension) return jsonError("Only JPG, PNG and WebP photos are supported.");
    if (file.size <= 0 || file.size > 8 * 1024 * 1024) {
      return jsonError("Photo must be smaller than 8 MB.");
    }

    const supabase = await createClient();
    const { data: listing, error: listingError } = await supabase
      .from("produce_listings")
      .select("id")
      .eq("id", id)
      .eq("farmer_id", current.user.id)
      .maybeSingle();
    if (listingError) return jsonError(listingError.message, 400);
    if (!listing) return jsonError("Listing not found.", 404);

    const path = `${current.user.id}/${id}.${extension}`;
    const { error: uploadError } = await supabase.storage
      .from("listing-photos")
      .upload(path, file, { upsert: true, contentType: file.type, cacheControl: "3600" });
    if (uploadError) return jsonError(uploadError.message, 400);

    const { data: publicData } = supabase.storage.from("listing-photos").getPublicUrl(path);
    const { error: updateError } = await supabase
      .from("produce_listings")
      .update({ image_url: publicData.publicUrl })
      .eq("id", id)
      .eq("farmer_id", current.user.id);
    if (updateError) return jsonError(updateError.message, 400);

    return NextResponse.json({ image_url: publicData.publicUrl });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to upload crop photo.", 400);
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
      .select("id")
      .eq("id", id)
      .eq("farmer_id", current.user.id)
      .maybeSingle();
    if (listingError) return jsonError(listingError.message, 400);
    if (!listing) return jsonError("Listing not found.", 404);

    const paths = ["jpg", "png", "webp"].map((extension) => `${current.user.id}/${id}.${extension}`);
    const { error: removeError } = await supabase.storage.from("listing-photos").remove(paths);
    if (removeError) return jsonError(removeError.message, 400);

    const { error: updateError } = await supabase
      .from("produce_listings")
      .update({ image_url: null })
      .eq("id", id)
      .eq("farmer_id", current.user.id);
    if (updateError) return jsonError(updateError.message, 400);

    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return jsonError(error instanceof Error ? error.message : "Unable to remove crop photo.", 400);
  }
}
