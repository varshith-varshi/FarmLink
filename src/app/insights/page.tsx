import { Suspense } from "react";
import { io } from "next/cache";
import { requireRole } from "@/lib/auth";
import { FarmerInsights } from "./insights";
import "../management.css";

export default function InsightsPage() {
  return <Suspense fallback={<main className="management-page">Loading AI insights…</main>}><InsightsGate /></Suspense>;
}
async function InsightsGate() {
  await io();
  await requireRole(["farmer"], "/insights");
  return <FarmerInsights />;
}
