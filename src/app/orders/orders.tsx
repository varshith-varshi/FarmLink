"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createDemoOrder, readDemoStore, subscribeDemoStore } from "@/lib/demo-store";

type Quotation = { id: string; quantity: number; unit_price: number; status: string; notes: string | null; farmer: { full_name?: string; business_name?: string | null; location?: string | null } | null; listing: { crop?: string; variety?: string | null; unit?: string; location?: string } | null };
type Order = { id: string; quotation_id: string; status: string; total_amount: number; pickup_location: string; delivery_location: string; created_at: string; farmer: { full_name?: string; business_name?: string | null } | null; quotation: { quantity: number; unit_price: number; listing: { crop?: string; variety?: string | null; unit?: string } | null } | null };

export function BuyerOrders() {
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [delivery, setDelivery] = useState("");
  const [selected, setSelected] = useState<Quotation | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function load() {
    setLoading(true); setError("");
    if (process.env.NEXT_PUBLIC_FARMLINK_DEMO_MODE === "true") {
      const store = readDemoStore();
      setQuotations(store.quotes.filter((item) => item.status === "accepted").map((item) => ({
        id: item.id,
        quantity: item.quantity,
        unit_price: item.proposedPrice,
        status: "accepted",
        notes: item.message || null,
        farmer: { full_name: item.farmerName, business_name: item.farmerName },
        listing: { crop: item.crop, variety: null, unit: item.unit, location: "Local demo" },
      })));
      setOrders(store.orders.map((item) => ({
        id: item.id,
        quotation_id: item.quotationId,
        status: item.status,
        total_amount: item.totalAmount,
        pickup_location: item.pickupLocation,
        delivery_location: item.deliveryLocation,
        created_at: item.createdAt,
        farmer: { full_name: item.farmerName, business_name: item.farmerName },
        quotation: { quantity: item.quantity, unit_price: item.unitPrice, listing: { crop: item.crop, variety: null, unit: item.unit } },
      })));
      setLoading(false);
      return;
    }
    try {
      const [quotationResponse, orderResponse] = await Promise.all([fetch("/api/buyer/quotations", { cache: "no-store" }), fetch("/api/buyer/orders", { cache: "no-store" })]);
      const quotationBody = await quotationResponse.json() as { quotations?: Quotation[]; error?: string };
      const orderBody = await orderResponse.json() as { orders?: Order[]; error?: string };
      if (!quotationResponse.ok) throw new Error(quotationBody.error ?? "Unable to load accepted quotations.");
      if (!orderResponse.ok) throw new Error(orderBody.error ?? "Unable to load orders.");
      setQuotations(quotationBody.quotations ?? []); setOrders(orderBody.orders ?? []);
    } catch (loadError) { setError(loadError instanceof Error ? loadError.message : "Unable to load orders."); } finally { setLoading(false); }
  }
  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    const unsubscribe = process.env.NEXT_PUBLIC_FARMLINK_DEMO_MODE === "true"
      ? subscribeDemoStore(() => void load())
      : () => undefined;
    return () => { window.clearTimeout(timer); unsubscribe(); };
  }, []);

  async function confirmOrder() {
    if (!selected || !delivery.trim()) return;
    setSubmitting(true); setError(""); setMessage("");
    try {
      if (process.env.NEXT_PUBLIC_FARMLINK_DEMO_MODE === "true") {
        const order = createDemoOrder(selected.id, delivery);
        setMessage(`Order confirmed. Order ID: ${order.id}.`);
        setSelected(null);
        setDelivery("");
        await load();
        setSubmitting(false);
        return;
      }
      const response = await fetch("/api/buyer/orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ quotation_id: selected.id, delivery_location: delivery }) });
      const body = await response.json() as { order?: Order; error?: string };
      if (!response.ok) throw new Error(body.error ?? "Unable to confirm order.");
      setMessage(`Order confirmed. Order ID: ${body.order?.id ?? "created"}.`); setSelected(null); setDelivery(""); void load();
    } catch (confirmError) { setError(confirmError instanceof Error ? confirmError.message : "Unable to confirm order."); } finally { setSubmitting(false); }
  }

  return <main className="management-page"><header className="management-header"><div><Link href="/" className="back-link">← Dashboard</Link><p className="eyebrow">BUYER WORKSPACE</p><h1>My orders</h1><p className="muted">Confirm accepted quotations and track your confirmed purchases.</p></div><Link className="secondary-button" href="/marketplace">Browse marketplace</Link></header>
    {message && <div className="notice success">{message}</div>}{error && <div className="notice error">{error}</div>}
    {selected && <section className="management-card order-confirm-card"><div className="card-heading"><div><h2>Confirm order</h2><p>{selected.listing?.crop ?? "Produce"} · {selected.quantity} {selected.listing?.unit ?? "unit"} at ₹{Number(selected.unit_price).toLocaleString("en-IN")}/{selected.listing?.unit ?? "unit"}</p></div><button className="plain-button" onClick={() => setSelected(null)}>Cancel</button></div><p>Farmer: <strong>{selected.farmer?.business_name || selected.farmer?.full_name || "Farmer"}</strong> · Pickup: {selected.listing?.location || selected.farmer?.location || "See listing"}</p><label className="form-field"><span>Delivery location</span><input value={delivery} onChange={(event) => setDelivery(event.target.value)} placeholder="Where should this order be delivered?" required /></label><button className="primary-button" disabled={submitting || !delivery.trim()} onClick={() => void confirmOrder()}>{submitting ? "Confirming…" : "Confirm and create order"}</button></section>}
    {loading ? <div className="empty-management">Loading orders…</div> : <><section><div className="section-title"><div><h2>Accepted quotations</h2><p>Only accepted quotations can be confirmed.</p></div></div>{quotations.filter((quotation) => !orders.some((order) => order.quotation_id === quotation.id)).length === 0 ? <div className="management-card empty-management">No accepted quotations are waiting for confirmation.</div> : <div className="order-quotation-list">{quotations.filter((quotation) => !orders.some((order) => order.quotation_id === quotation.id)).map((quotation) => <article className="management-card order-quotation-card" key={quotation.id}><div><p className="eyebrow">{quotation.listing?.crop ?? "Produce"}{quotation.listing?.variety ? ` · ${quotation.listing.variety}` : ""}</p><h2>{quotation.farmer?.business_name || quotation.farmer?.full_name || "Farmer"}</h2><p>{quotation.quantity} {quotation.listing?.unit ?? "unit"} · ₹{Number(quotation.unit_price).toLocaleString("en-IN")}/{quotation.listing?.unit ?? "unit"}</p></div><button className="primary-button" onClick={() => setSelected(quotation)}>Confirm Order</button></article>)}</div>}</section><section className="orders-section"><div className="section-title"><div><h2>Confirmed orders</h2><p>Your orders created from accepted quotations.</p></div></div>{orders.length === 0 ? <div className="management-card empty-management">No confirmed orders yet.</div> : <div className="order-quotation-list">{orders.map((order) => <article className="management-card order-quotation-card" key={order.id}><div><p className="eyebrow">ORDER {order.id.slice(0, 8)}</p><h2>{order.quotation?.listing?.crop ?? "Produce"}</h2><p>{order.quotation?.quantity} {order.quotation?.listing?.unit ?? "unit"} · ₹{Number(order.quotation?.unit_price ?? order.total_amount).toLocaleString("en-IN")}/{order.quotation?.listing?.unit ?? "unit"}</p><small>{order.pickup_location} → {order.delivery_location}</small></div><span className={`status-badge ${order.status}`}>{order.status.replace("_", " ")}</span></article>)}</div>}</section></>}
  </main>;
}
