import { redirect } from "next/navigation";
import { isDemoMode } from "@/lib/demo-mode";
import "../auth.css";
import Link from "next/link";

export default function Verify() {
  if (isDemoMode()) redirect("/");
  return <main className="auth-page"><section className="auth-card"><div className="auth-brand"><div className="auth-brand-mark">✦</div>farmlink</div><h1>Check your inbox</h1><p className="auth-subtitle">We sent a verification link to your email. Verify your address, then return here to sign in.</p><div className="auth-success">Email verification is required before your account can access FarmLink.</div><p className="auth-footer"><Link className="auth-link" href="/auth/login">Back to sign in</Link></p></section></main>;
}
