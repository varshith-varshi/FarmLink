import { Suspense } from "react";
import { io } from "next/cache";
import { requireRole } from "@/lib/auth";
import { isDemoMode } from "@/lib/demo-mode";
import { FarmerInsights } from "./insights";
import "../management.css";

export default function InsightsPage() {
  if (isDemoMode()) return <FarmerInsights />;
  return <Suspense fallback={<main className="management-page">Loading AI insights…</main>}><InsightsGate /></Suspense>;
}
async function InsightsGate() {
  await io();
  await requireRole(["farmer"], "/insights");
  return <FarmerInsights />;
}
