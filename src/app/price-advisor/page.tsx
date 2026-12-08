import { Suspense } from "react";
import { io } from "next/cache";
import { requireRole } from "@/lib/auth";
import { PriceAdvisor } from "./price-advisor";
import "../management.css";

export default function PriceAdvisorPage() {
  return (
    <Suspense fallback={<main className="management-page">Loading AI Price Advisor…</main>}>
      <PriceAdvisorGate />
    </Suspense>
  );
}

async function PriceAdvisorGate() {
  await io();
  const current = await requireRole(["farmer"], "/price-advisor");
  return (
    <PriceAdvisor
      initialDistrict={current.profile?.district ?? ""}
      initialState={current.profile?.state ?? ""}
    />
  );
}
