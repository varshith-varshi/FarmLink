import { Suspense } from "react";
import { io } from "next/cache";
import { requireRole } from "@/lib/auth";
import { isDemoMode } from "@/lib/demo-mode";
import { FarmerQuotations } from "./quotations";
import "../management.css";

export default function QuotationsPage() {
  if (isDemoMode()) return <FarmerQuotations/>;
  return <Suspense fallback={<main className="management-page">Loading quotations…</main>}><QuotationsGate /></Suspense>;
}

async function QuotationsGate() {
  await io();
  await requireRole(["farmer"], "/quotations");
  return <FarmerQuotations />;
}
