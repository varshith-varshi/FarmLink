import "server-only";

export function isDemoMode() {
  return process.env.FARMLINK_DEMO_MODE === "true";
}
