import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { isDemoMode } from "@/lib/demo-mode";

export async function GET(request: Request) {
  if (isDemoMode()) return NextResponse.redirect(new URL("/", request.url));

  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const next = requestUrl.searchParams.get("next");
  if (!code) return NextResponse.redirect(new URL("/auth/login?error=verification", request.url));
  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    const errorCode = /code challenge|code verifier/i.test(error.message)
      ? "verification_host_mismatch"
      : error.message;
    return NextResponse.redirect(new URL(`/auth/login?error=${encodeURIComponent(errorCode)}`, request.url));
  }
  const { data: { user } } = await supabase.auth.getUser();
  if (user) {
    const { data: existing } = await supabase.from("profiles").select("id").eq("id", user.id).maybeSingle();
    if (!existing) {
      const role = ["farmer", "buyer", "logistics"].includes(String(user.user_metadata?.role)) ? String(user.user_metadata.role) : "farmer";
      const { error: profileError } = await supabase.from("profiles").insert({ id: user.id, role, full_name: String(user.user_metadata?.full_name ?? user.email?.split("@")[0] ?? "FarmLink user"), phone: String(user.user_metadata?.phone ?? "") });
      if (profileError) return NextResponse.redirect(new URL(`/auth/login?error=${encodeURIComponent("Your account was verified, but profile setup failed. Please contact support.")}`, request.url));
    }
  }
  return NextResponse.redirect(new URL(next?.startsWith("/") ? next : "/", request.url));
}
