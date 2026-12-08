import { NextResponse } from "next/server";
import { getApiUser } from "@/lib/auth";

export async function GET() {
  try {
    const current = await getApiUser(["buyer", "farmer"]);
    if (!current) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

    // The connected Supabase schema currently has no notifications table.
    // Return an empty feed until notification storage is added through a reviewed migration.
    return NextResponse.json({ notifications: [] });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to load notifications." },
      { status: 500 },
    );
  }
}
