"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { readDemoStore, subscribeDemoStore, type DemoQuote } from "@/lib/demo-store";
import "../../management.css";

export default function BuyerQuotationsPage() {
  const [quotations, setQuotations] = useState<DemoQuote[]>([]);
  useEffect(() => {
    const refresh = () => setQuotations(readDemoStore().quotes);
    refresh();
    return subscribeDemoStore(refresh);
  }, []);

  return <main className="management-page">
    <header className="management-header"><div><Link href="/buyer" className="back-link">← Buyer dashboard</Link><p className="eyebrow">BUYER WORKSPACE</p><h1>My Quotations</h1><p className="muted">Track quotation requests sent to farmers and their responses.</p></div><Link className="secondary-button" href="/marketplace">Browse marketplace</Link></header>
    {quotations.length === 0 ? <div className="management-card empty-management"><h2>No quotations yet</h2><p>Open a marketplace listing and send your first quotation request.</p></div> :
      <section className="quotation-list">{quotations.map((item) => <article className="management-card quotation-card" key={item.id}>
        <div className="quotation-card-head"><div><p className="eyebrow">{item.crop}</p><h2>{item.farmerName || "FarmLink farmer"}</h2><span className={`status-badge ${item.status}`}>{item.status}</span></div><time>{new Date(item.createdAt).toLocaleDateString("en-IN")}</time></div>
        <div className="quotation-facts"><div><small>REQUESTED</small><b>{item.quantity} {item.unit}</b></div><div><small>OFFERED PRICE</small><b>₹{item.proposedPrice.toLocaleString("en-IN")} / {item.unit}</b></div><div><small>MESSAGE</small><b>{item.message || "No message included"}</b></div></div>
        {item.status === "accepted" && <p className="quotation-next-step"><Link href="/orders" className="text-button">Continue to order confirmation →</Link></p>}
      </article>)}</section>}
  </main>;
}
