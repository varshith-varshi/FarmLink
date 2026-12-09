import { Suspense } from "react";
import { io } from "next/cache";
import { requireRole } from "@/lib/auth";
import { isDemoMode } from "@/lib/demo-mode";
import { BuyerOrders } from "./orders";
import "../management.css";

export default function OrdersPage() {
  if (isDemoMode()) return <BuyerOrders/>;
  return <Suspense fallback={<main className="management-page">Loading orders…</main>}><OrdersGate /></Suspense>;
}

async function OrdersGate() {
  await io();
  await requireRole(["buyer"], "/orders");
  return <BuyerOrders />;
}
