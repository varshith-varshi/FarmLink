import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SupabaseSetupGuard } from "./supabase-setup-guard";
import { DemoSeed } from "./demo-seed";
import { isDemoMode } from "@/lib/demo-mode";
import "./globals.css";
import "./demo.css";

export const metadata: Metadata = {
  title: "FarmLink | Agricultural commerce, connected",
  description: "A B2B marketplace connecting farmers and buyers with live shared demo listings.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  const content = isDemoMode()
    ? children
    : <SupabaseSetupGuard>{children}</SupabaseSetupGuard>;

  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col"><DemoSeed />{content}</body>
    </html>
  );
}
