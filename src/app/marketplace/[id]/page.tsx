import { Suspense } from "react";
import { io } from "next/cache";
import { requireRole } from "@/lib/auth";
import { isDemoMode } from "@/lib/demo-mode";
import { MarketplaceDetail } from "./marketplace-detail";
import "../../management.css";

export default function MarketplaceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  if (isDemoMode()) {
    return <Suspense fallback={<main className="management-page">Loading listing…</main>}><MarketplaceDetailGate params={params} demo/></Suspense>;
  }
  return <Suspense fallback={<main className="management-page">Loading listing…</main>}><MarketplaceDetailGate params={params}/></Suspense>;
}

async function MarketplaceDetailGate({ params, demo = false }: { params: Promise<{ id: string }>; demo?: boolean }) {
  if (!demo) {
    await io();
    await requireRole(["buyer"]);
  }
  return <MarketplaceDetail id={(await params).id}/>;
}
