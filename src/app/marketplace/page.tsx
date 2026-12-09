import { Suspense } from "react";
import { io } from "next/cache";
import { requireRole } from "@/lib/auth";
import { isDemoMode } from "@/lib/demo-mode";
import { Marketplace } from "./marketplace";
import "../management.css";

export default function MarketplacePage() {
  if (isDemoMode()) return <Marketplace/>;
  return <Suspense fallback={<main className="management-page">Loading marketplace…</main>}><MarketplaceGate /></Suspense>;
}

async function MarketplaceGate() {
  await io();
  await requireRole(["buyer"], "/marketplace");
  return <Marketplace />;
}
