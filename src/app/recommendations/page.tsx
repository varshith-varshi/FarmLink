import { Suspense } from "react";
import { io } from "next/cache";
import { requireRole } from "@/lib/auth";
import { BuyerRecommendations } from "./recommendations";
import "../management.css";

export default function RecommendationsPage() {
  return <Suspense fallback={<main className="management-page">Loading recommendations…</main>}><RecommendationsGate /></Suspense>;
}
async function RecommendationsGate() {
  await io();
  await requireRole(["buyer"], "/recommendations");
  return <BuyerRecommendations />;
}
