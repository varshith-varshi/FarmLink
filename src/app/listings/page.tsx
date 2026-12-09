import { Suspense } from "react";
import { io } from "next/cache";
import { requireRole } from "@/lib/auth";
import { isDemoMode } from "@/lib/demo-mode";
import { ListingsManager } from "./listings-manager";
import "../management.css";

export default function ListingsPage() {
  if (isDemoMode()) return <ListingsManager farmerName="Demo Farmer"/>;
  return <Suspense fallback={<main className="management-page">Loading listings…</main>}><ListingsGate /></Suspense>;
}

async function ListingsGate() {
  await io();
  const current = await requireRole(["farmer"], "/listings");
  return <ListingsManager farmerName={current.profile?.full_name ?? "Farmer"} />;
}
