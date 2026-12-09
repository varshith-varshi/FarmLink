"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { readDemoStore, subscribeDemoStore, setDemoQuoteStatus } from "@/lib/demo-store";

type Quotation = {
  id: string;
  quantity: number;
  unit_price: number;
  status: string;
  notes: string | null;
  created_at: string;
  buyer: { full_name?: string; business_name?: string | null } | null;
  listing: { crop?: string; variety?: string | null; unit?: string } | null;
  order_exists?: boolean;
};

export function FarmerQuotations() {
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [updating, setUpdating] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError("");
    if (process.env.NEXT_PUBLIC_FARMLINK_DEMO_MODE === "true") {
      const store = readDemoStore();
      setQuotations(store.quotes.map((item) => ({
        id: item.id,
        quantity: item.quantity,
        unit_price: item.proposedPrice,
        status: item.status === "declined" ? "rejected" : item.status,
        notes: item.message || null,
        created_at: item.createdAt,
        buyer: { full_name: item.buyerName },
        listing: { crop: item.crop, variety: null, unit: item.unit },
        order_exists: false,
      })));
      setLoading(false);
      return;
    }
    try {
      const response = await fetch("/api/farmer/quotations", { cache: "no-store" });
      const body = await response.json() as { quotations?: Quotation[]; error?: string };
      if (!response.ok) throw new Error(body.error ?? "Unable to load quotations.");
      setQuotations(body.quotations ?? []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Unable to load quotations.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    const unsubscribe = process.env.NEXT_PUBLIC_FARMLINK_DEMO_MODE === "true"
      ? subscribeDemoStore(() => void load())
      : () => undefined;
    return () => { window.clearTimeout(timer); unsubscribe(); };
  }, []);

  async function updateStatus(id: string, status: "accepted" | "rejected") {
    setUpdating(id);
    setError("");
    setMessage("");
    try {
      if (process.env.NEXT_PUBLIC_FARMLINK_DEMO_MODE === "true") {
        setDemoQuoteStatus(id, status === "accepted" ? "accepted" : "declined");
        setMessage(`Quotation ${status}.`);
        setUpdating(null);
        await load();
        return;
      }
      const response = await fetch(`/api/farmer/quotations/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const body = await response.json() as { quotation?: Quotation; error?: string; notificationError?: string };
      if (!response.ok) throw new Error(body.error ?? "Unable to update quotation.");
      if (body.quotation) setQuotations((items) => items.map((item) => item.id === id ? { ...item, ...body.quotation } : item));
      setMessage(`Quotation ${status}.`);
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Unable to update quotation.");
    } finally {
      setUpdating(null);
    }
  }

  return <main className="management-page">
    <header className="management-header"><div><Link href="/" className="back-link">← Dashboard</Link><p className="eyebrow">FARMER WORKSPACE</p><h1>Buyer quotations</h1><p className="muted">Review incoming interest and decide which requests move toward an order.</p></div><Link className="secondary-button" href="/listings">My listings</Link></header>
    {message && <div className="notice success">{message}</div>}
    {error && <div className="notice error">{error}</div>}
    {loading ? <div className="empty-management">Loading incoming quotations…</div> : quotations.length === 0 ? <div className="management-card empty-management"><h2>No quotations yet</h2><p>Buyer requests for your active listings will appear here.</p></div> : <section className="quotation-list">{quotations.map((quotation) => {
      const buyerName = quotation.buyer?.business_name || quotation.buyer?.full_name || "Buyer";
      const crop = quotation.listing?.crop || "Produce listing";
      const pending = quotation.status === "pending";
      return <article className="management-card quotation-card" key={quotation.id}>
        <div className="quotation-card-head"><div><p className="eyebrow">{crop}{quotation.listing?.variety ? ` · ${quotation.listing.variety}` : ""}</p><h2>{buyerName}</h2><span className={`status-badge ${quotation.status}`}>{quotation.status}</span></div><time dateTime={quotation.created_at}>{new Date(quotation.created_at).toLocaleDateString("en-IN")}</time></div>
        <div className="quotation-facts"><div><small>REQUESTED</small><b>{quotation.quantity} {quotation.listing?.unit ?? "unit"}</b></div><div><small>OFFERED PRICE</small><b>₹{Number(quotation.unit_price).toLocaleString("en-IN")}</b></div><div><small>MESSAGE</small><b>{quotation.notes || "No message included"}</b></div></div>
        {pending ? <div className="listing-actions"><button disabled={updating === quotation.id} onClick={() => void updateStatus(quotation.id, "rejected")} className="danger-text">Reject</button><button disabled={updating === quotation.id} onClick={() => void updateStatus(quotation.id, "accepted")}>{updating === quotation.id ? "Updating…" : "Accept quotation"}</button></div> : quotation.status === "accepted" ? <p className="quotation-next-step">Accepted. Order creation can continue from this quotation{quotation.order_exists ? "; an order already exists." : "."}</p> : null}
      </article>;
    })}</section>}
  </main>;
}
