import { redirect } from "next/navigation";
import { isDemoMode } from "@/lib/demo-mode";
import "../auth.css";
import { AuthForm } from "../auth-form";

export default function ForgotPassword() {
  if (isDemoMode()) redirect("/");
  return <AuthForm mode="forgot"/>;
}
