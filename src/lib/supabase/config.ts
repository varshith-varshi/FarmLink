export function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, "");
  // Supabase now issues publishable keys; retain the anon-key fallback for older projects.
  const anonKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  if (!url || !anonKey) {
    throw new Error(
      "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and either NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY or NEXT_PUBLIC_SUPABASE_ANON_KEY.",
    );
  }

  try {
    const parsed = new URL(url);
    if (parsed.pathname !== "/" || !["https:", "http:"].includes(parsed.protocol)) {
      throw new Error("NEXT_PUBLIC_SUPABASE_URL must be the project URL, not a REST API URL.");
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes("REST API URL")) throw error;
    throw new Error("NEXT_PUBLIC_SUPABASE_URL must be a valid Supabase project URL.");
  }

  return { url, anonKey };
}
