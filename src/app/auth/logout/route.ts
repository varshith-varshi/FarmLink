import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isDemoMode } from "@/lib/demo-mode";

function home(request: Request) {
  return NextResponse.redirect(new URL("/", request.url));
}

export async function GET(request: Request) {
  if (isDemoMode()) return home(request);
  const supabase = await createClient();
  await supabase.auth.signOut();
  return NextResponse.redirect(new URL("/auth/login", request.url));
}

export async function POST(request: Request) {
  if (isDemoMode()) return home(request);
  const supabase = await createClient();
  await supabase.auth.signOut();
  return NextResponse.redirect(new URL("/auth/login", request.url), 303);
}
