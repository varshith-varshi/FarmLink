"use client";

import type { ReactNode } from "react";

export function SupabaseSetupGuard({ children }: { children: ReactNode }) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();

  let problem = "";
  if (!url || !key) {
    problem = "FarmLink needs your Supabase project URL and public key before sign-in and marketplace data can work.";
  } else {
    try {
      const parsed = new URL(url);
      if (!["https:", "http:"].includes(parsed.protocol) || parsed.pathname !== "/") {
        problem = "The Supabase URL must be the project URL, for example https://your-project.supabase.co.";
      }
    } catch {
      problem = "The Supabase URL is not valid. Check the Project URL in your Supabase dashboard.";
    }
  }

  if (!problem) return children;

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        padding: "28px",
        background: "#f5f8f4",
        color: "#18251e",
        fontFamily: "Arial, Helvetica, sans-serif",
      }}
    >
      <section
        style={{
          width: "min(100%, 720px)",
          padding: "clamp(24px, 5vw, 44px)",
          background: "#fff",
          border: "1px solid #e2eae2",
          borderRadius: "18px",
          boxShadow: "0 18px 55px rgba(30, 64, 40, .08)",
        }}
      >
        <div style={{ color: "#347c4c", fontWeight: 800, letterSpacing: ".08em", fontSize: 12 }}>
          FARMLINK · INITIAL SETUP
        </div>
        <h1 style={{ fontSize: "clamp(26px, 4vw, 36px)", margin: "14px 0 10px", letterSpacing: "-.04em" }}>
          Connect your Supabase project
        </h1>
        <p style={{ color: "#647268", lineHeight: 1.65, margin: "0 0 24px" }}>{problem}</p>

        <ol style={{ color: "#35463a", lineHeight: 1.8, paddingLeft: 22 }}>
          <li>Open your Supabase project and go to <strong>Project Settings → API</strong>.</li>
          <li>Copy the <strong>Project URL</strong> and its <strong>Publishable key</strong> (or legacy anon key).</li>
          <li>Open the FarmLink project folder and edit the root <code>.env.local</code> file.</li>
          <li>Save the values, then restart the Next.js development server.</li>
        </ol>

        <div style={{ background: "#f4f7f3", border: "1px solid #e3ebe2", borderRadius: 10, padding: 16, overflowX: "auto" }}>
          <code style={{ whiteSpace: "pre", fontSize: 12, lineHeight: 1.8 }}>
            {"NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co\nNEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLIC_KEY"}
          </code>
        </div>
        <p style={{ color: "#8a5b31", fontSize: 13, lineHeight: 1.6, margin: "18px 0 0" }}>
          Never put a Supabase service_role or secret key in a NEXT_PUBLIC_ variable. The browser must only receive a publishable/anon key.
        </p>
      </section>
    </main>
  );
}
