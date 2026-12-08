import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { summarizeSupabaseError } from "@/lib/supabase/diagnostics";

export const getCurrentUser = cache(async () => {
  const supabase = await createClient();
  let authResult;
  try {
    authResult = await supabase.auth.getUser();
  } catch (error) {
    console.error("[FarmLink] Supabase auth.getUser failed", summarizeSupabaseError(error));
    throw error;
  }

  const { data: { user }, error } = authResult;
  if (error) {
    console.error("[FarmLink] Supabase auth.getUser returned an error", summarizeSupabaseError(error));
    const status = "status" in error && typeof error.status === "number" ? error.status : undefined;
    if (error.name === "AuthSessionMissingError" || status === 401) return null;
    throw error;
  }
  if (!user) return null;

  const profileColumns = "id,full_name,role,phone,city,district,state";
  let { data: baseProfile, error: profileError } = await supabase
    .from("profiles")
    .select(profileColumns)
    .eq("id", user.id)
    .maybeSingle();

  if (!baseProfile && !profileError) {
    const metadataRole = String(user.user_metadata?.role ?? "");
    const role = ["farmer", "buyer", "logistics"].includes(metadataRole) ? metadataRole : "farmer";
    const fullName = String(user.user_metadata?.full_name ?? user.email?.split("@")[0] ?? "FarmLink user").trim();
    const phone = String(user.user_metadata?.phone ?? "").trim();
    const created = await supabase
      .from("profiles")
      .insert({ id: user.id, role, full_name: fullName || "FarmLink user", phone })
      .select(profileColumns)
      .single();
    baseProfile = created.data;
    profileError = created.error;
  }

  if (profileError) {
    console.error("[FarmLink] Supabase profile lookup failed", summarizeSupabaseError(profileError));
    return { user, profile: null, profileError };
  }

  if (!baseProfile) return { user, profile: null, profileError: null };

  let businessName: string | null = null;
  if (baseProfile.role === "buyer") {
    const { data, error: businessError } = await supabase
      .from("buyer_profiles")
      .select("business_name")
      .eq("user_id", user.id)
      .maybeSingle();
    if (businessError) console.warn("[FarmLink] Buyer profile details unavailable", summarizeSupabaseError(businessError));
    businessName = data?.business_name ?? null;
  } else if (baseProfile.role === "farmer") {
    const { data, error: farmError } = await supabase
      .from("farmer_profiles")
      .select("farm_name")
      .eq("user_id", user.id)
      .maybeSingle();
    if (farmError) console.warn("[FarmLink] Farmer profile details unavailable", summarizeSupabaseError(farmError));
    businessName = data?.farm_name ?? null;
  }

  const location = [baseProfile.city, baseProfile.district, baseProfile.state].filter(Boolean).join(", ");
  const profile = { ...baseProfile, business_name: businessName, location };
  console.info(`[FarmLink] profile lookup completed userId=${user.id} role=${profile.role}`);
  return { user, profile, profileError: null };
});

export async function requireUser(nextPath = "/") {
  const current = await getCurrentUser();
  if (!current) {
    redirect(`/auth/login?next=${encodeURIComponent(nextPath)}`);
  }
  return current;
}

export async function requireRole(roles: string[], nextPath = "/") {
  const current = await requireUser(nextPath);
  if (current.profileError) throw current.profileError;
  if (!current.profile) redirect("/?error=not-authorized");
  if (!roles.includes(current.profile.role)) redirect("/?error=not-authorized");
  return current;
}

export async function getApiUser(roles: string[]) {
  const current = await getCurrentUser();
  if (current?.profileError) throw current.profileError;
  if (!current || !current.profile || !roles.includes(current.profile.role)) return null;
  return current;
}
