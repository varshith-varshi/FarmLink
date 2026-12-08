import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SupabaseSetupGuard } from "./supabase-setup-guard";
import "./globals.css";

export const metadata: Metadata = {
  title: "FarmLink | Agricultural commerce, connected",
  description: "A secure B2B marketplace connecting producers, buyers and logistics providers.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <SupabaseSetupGuard>{children}</SupabaseSetupGuard>
      </body>
    </html>
  );
}
