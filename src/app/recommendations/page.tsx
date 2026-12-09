import { Suspense } from "react";
import { io } from "next/cache";
import { requireRole } from "@/lib/auth";
import { isDemoMode } from "@/lib/demo-mode";
import { BuyerRecommendations } from "./recommendations";
import "../management.css";

export default function RecommendationsPage() {
  if (isDemoMode()) return <BuyerRecommendations/>;
  return <Suspense fallback={<main className="management-page">Loading recommendations…</main>}><RecommendationsGate /></Suspense>;
}
async function RecommendationsGate() {
  await io();
  await requireRole(["buyer"], "/recommendations");
  return <BuyerRecommendations />;
}
