import Link from "next/link";
import { isDemoMode } from "@/lib/demo-mode";

export default function Home() {
  return (
    <main className="demo-home">
      <header className="demo-topbar">
        <Link href="/" className="demo-brand"><span className="demo-brand-mark">🌿</span> FarmLink</Link>
        <span className="demo-mode-pill"><i /> {isDemoMode() ? "DEMO MODE" : "PREVIEW MODE"}</span>
      </header>

      <section className="demo-hero">
        <p className="demo-eyebrow">AGRICULTURAL B2B MARKETPLACE</p>
        <h1>From farm to market,<br /><span>connected.</span></h1>
        <p className="demo-hero-copy">A simple space for farmers to list fresh produce and for buyers to discover it, compare prices and send quotation requests.</p>
        <div className="demo-role-grid">
          <Link href="/farmer" className="demo-role-card">
            <div className="demo-role-icon farmer-icon">🌱</div>
            <span className="demo-role-kicker">FOR PRODUCERS</span>
            <h2>Farmer workspace</h2>
            <p>Create produce listings, manage availability and respond to buyer enquiries.</p>
            <span className="demo-role-action">Continue as Farmer <b>→</b></span>
          </Link>
          <Link href="/buyer" className="demo-role-card">
            <div className="demo-role-icon buyer-icon">🧺</div>
            <span className="demo-role-kicker">FOR PURCHASERS</span>
            <h2>Buyer marketplace</h2>
            <p>Explore available produce, filter listings and request quotations from farmers.</p>
            <span className="demo-role-action">Continue as Buyer <b>→</b></span>
          </Link>
        </div>
        <div className="demo-data-note"><strong>Demo workspace:</strong> No account or login is needed. Listings and quotation requests are saved in this browser profile and shared between the Farmer and Buyer views on this device.</div>
      </section>
      <footer className="demo-footer">FarmLink · Connecting producers, buyers and markets</footer>
    </main>
  );
}
