import { redirect } from "next/navigation";
import { isDemoMode } from "@/lib/demo-mode";
import { AuthForm } from "../auth-form";
import "../auth.css";

export default function Register() {
  if (isDemoMode()) redirect("/");
  return <AuthForm mode="register" />;
}
