"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Mode = "login" | "register" | "forgot" | "reset";
const messages: Record<string, string> = { configuration: "Supabase is not configured. Add the required environment variables and restart the app.", not_authorized: "Your account does not have access to this area.", verification_host_mismatch: "Your email address is confirmed, but the verification link could not finish creating your login session. Sign in below with the email and password you registered with. Keep using http://localhost:3000 and do not switch to 127.0.0.1." };

export function AuthForm({ mode, error }: { mode: Mode; error?: string }) {
  const router = useRouter();
  const [formError, setFormError] = useState(error ? messages[error] ?? error : "");
  const [nextPath, setNextPath] = useState("/");
  const [success, setSuccess] = useState(""); const [loading, setLoading] = useState(false);
  useEffect(() => {
    let mounted = true;
    const timeout = window.setTimeout(() => {
      if (!mounted) return;
      const params = new URLSearchParams(window.location.search);
      const queryError = params.get("error");
      const next = params.get("next");
      if (!error && queryError) setFormError(messages[queryError] ?? queryError);
      if (next?.startsWith("/")) setNextPath(next);
    }, 0);
    return () => { mounted = false; window.clearTimeout(timeout); };
  }, [error]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setFormError(""); setSuccess(""); setLoading(true);
    const form = new FormData(event.currentTarget); const email = String(form.get("email") ?? "").trim();
    try {
      const supabase = createClient();
      if (mode === "login") {
        const { error: authError } = await supabase.auth.signInWithPassword({ email, password: String(form.get("password") ?? "") });
        if (authError) throw authError;
        router.push(String(form.get("next") || "/")); return;
      }
      if (mode === "register") {
        const password = String(form.get("password") ?? "");
        if (password !== String(form.get("confirmPassword") ?? "")) throw new Error("Passwords do not match.");
        if (password.length < 8) throw new Error("Password must be at least 8 characters.");
        const fullName = String(form.get("fullName") ?? "").trim();
        const requestedRole = String(form.get("role") ?? "farmer");
        const allowedRoles = ["farmer", "buyer", "logistics"] as const;
        if (!allowedRoles.includes(requestedRole as (typeof allowedRoles)[number])) throw new Error("Choose a valid account type.");
        const role = requestedRole as (typeof allowedRoles)[number];
        const { data, error: authError } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=/`, data: { full_name: fullName, phone: String(form.get("phone") ?? "").trim(), role } } });
        if (authError) throw authError;
        if (data.session && data.user) { const { error: profileError } = await supabase.from("profiles").insert({ id: data.user.id, role, full_name: fullName, phone: String(form.get("phone") ?? "").trim() }); if (profileError) throw profileError; router.push("/"); return; }
        setSuccess("Account created. Check your email to verify your address before signing in."); return;
      }
      if (mode === "forgot") {
        const { error: authError } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/auth/callback?next=/auth/reset-password` });
        if (authError) throw authError; setSuccess("If an account exists for this email, a password reset link has been sent."); return;
      }
      const { error: authError } = await supabase.auth.updateUser({ password: String(form.get("password") ?? "") });
      if (authError) throw authError; setSuccess("Password updated. Redirecting to your dashboard..."); window.setTimeout(() => router.push("/"), 900);
    } catch (caught) { setFormError(caught instanceof Error ? caught.message : "Something went wrong. Please try again."); } finally { setLoading(false); }
  }
  const title = mode === "login" ? "Welcome back" : mode === "register" ? "Create your account" : mode === "forgot" ? "Reset your password" : "Choose a new password";
  const subtitle = mode === "login" ? "Sign in to manage your farm network." : mode === "register" ? "Join the trusted network for agricultural commerce." : mode === "forgot" ? "We’ll send a secure reset link to your email." : "Use a strong password you have not used elsewhere.";
  return <main className="auth-page"><section className="auth-card"><div className="auth-brand"><div className="auth-brand-mark">✦</div>farmlink</div><h1>{title}</h1><p className="auth-subtitle">{subtitle}</p>{formError && <div className="auth-error">{formError}</div>}{success && <div className="auth-success">{success}</div>}<form className="auth-form" onSubmit={submit}>
    {mode === "register" && <><div className="auth-field"><label htmlFor="fullName">Full name</label><input id="fullName" name="fullName" required autoComplete="name" /></div><div className="auth-field"><label htmlFor="phone">Phone number</label><input id="phone" name="phone" required type="tel" autoComplete="tel" /></div><div className="auth-field"><label htmlFor="role">Account type</label><select id="role" name="role" defaultValue="farmer"><option value="farmer">Farmer / FPO</option><option value="buyer">Bulk Buyer</option><option value="logistics">Logistics Provider</option></select><span className="role-note">Your account type controls which workflows and data you can access.</span></div></>}
    {mode !== "reset" && <div className="auth-field"><label htmlFor="email">Email address</label><input id="email" name="email" required type="email" autoComplete="email" /></div>}
    {mode !== "forgot" && <div className="auth-field"><label htmlFor="password">{mode === "reset" ? "New password" : "Password"}</label><input id="password" name="password" required type="password" minLength={8} autoComplete={mode === "login" ? "current-password" : "new-password"} /></div>}
    {mode === "register" && <div className="auth-field"><label htmlFor="confirmPassword">Confirm password</label><input id="confirmPassword" name="confirmPassword" required type="password" minLength={8} autoComplete="new-password" /></div>}
    {mode === "login" && <div className="auth-inline"><span /> <Link className="auth-link" href="/auth/forgot-password">Forgot password?</Link></div>}
    {mode === "login" && <input type="hidden" name="next" value={nextPath} />}
    <button className="auth-button" disabled={loading}>{loading ? "Please wait…" : mode === "login" ? "Sign in" : mode === "register" ? "Create account" : mode === "forgot" ? "Send reset link" : "Update password"}</button>
  </form>{mode === "login" ? <p className="auth-footer">New to FarmLink? <Link className="auth-link" href="/auth/register">Create an account</Link></p> : mode === "register" ? <p className="auth-footer">Already have an account? <Link className="auth-link" href="/auth/login">Sign in</Link></p> : <p className="auth-footer"><Link className="auth-link" href="/auth/login">Back to sign in</Link></p>}</section></main>;
}
