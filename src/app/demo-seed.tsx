"use client";

import { useEffect } from "react";
import { ensureDemoListingsSeeded } from "@/lib/demo-store";

export function DemoSeed() {
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_FARMLINK_DEMO_MODE === "true") {
      ensureDemoListingsSeeded();
    }
  }, []);

  return null;
}
