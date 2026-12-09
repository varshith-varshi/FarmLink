"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { createDemoRequirement, readDemoStore, setDemoRequirementStatus, subscribeDemoStore, type DemoRequirement } from "@/lib/demo-store";
import "../../management.css";

export default function BuyerRequirementsPage() {
  const [requirements, setRequirements] = useState<DemoRequirement[]>([]);
  const [crop, setCrop] = useState("");
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState("kg");
  const [targetPrice, setTargetPrice] = useState("");
  const [location, setLocation] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const refresh = () => setRequirements(readDemoStore().requirements);
    refresh();
    return subscribeDemoStore(refresh);
  }, []);

  function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setMessage("");
    try {
      createDemoRequirement({
        crop,
        quantity: Number(quantity),
        unit,
        targetPrice: targetPrice.trim() ? Number(targetPrice) : null,
        location,
        message,
      });
      setCrop(""); setQuantity(""); setTargetPrice(""); setLocation(""); setMessage("");
      setError("");
      setMessage("Requirement published. It is saved in this browser's demo workspace.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to save requirement.");
    }
  }

  return <main className="management-page">
    <header className="management-header"><div><Link href="/buyer" className="back-link">← Buyer dashboard</Link><p className="eyebrow">BUYER WORKSPACE</p><h1>My Requirements</h1><p className="muted">Tell farmers what produce and quantity you are looking to source.</p></div><Link className="secondary-button" href="/marketplace">Browse marketplace</Link></header>
    {message && <div className="notice success">{message}</div>}{error && <div className="notice error">{error}</div>}
    <section className="management-grid">
      <form className="management-card listing-form" onSubmit={submit}>
        <div className="card-heading"><div><h2>Create a buying requirement</h2><p>Publish your sourcing need for farmers to review.</p></div></div>
        <div className="form-grid">
          <label className="form-field"><span>Crop *</span><input value={crop} onChange={(event) => setCrop(event.target.value)} maxLength={80} required placeholder="e.g. Tomato"/></label>
          <label className="form-field"><span>Quantity *</span><input type="number" min="0.01" step="0.01" value={quantity} onChange={(event) => setQuantity(event.target.value)} required/></label>
          <label className="form-field"><span>Unit</span><select value={unit} onChange={(event) => setUnit(event.target.value)}><option value="kg">kg</option><option value="quintal">Quintal</option><option value="MT">Metric tonnes</option></select></label>
          <label className="form-field"><span>Target price / unit (₹)</span><input type="number" min="0" step="0.01" value={targetPrice} onChange={(event) => setTargetPrice(event.target.value)} placeholder="Optional"/></label>
          <label className="form-field"><span>Preferred location *</span><input value={location} onChange={(event) => setLocation(event.target.value)} required maxLength={120} placeholder="e.g. Bengaluru, Karnataka"/></label>
          <label className="form-field"><span>Additional details</span><textarea value={message} onChange={(event) => setMessage(event.target.value)} rows={3} maxLength={1000} placeholder="Grade, delivery date, packaging…"/></label>
        </div>
        <button className="primary-button">Publish requirement</button>
      </form>
      <section className="management-card">
        <div className="card-heading"><div><h2>My buying requirements</h2><p>{requirements.length} requirement(s)</p></div></div>
        {requirements.length === 0 ? <div className="empty-management">No requirements yet. Add a sourcing requirement to get started.</div> :
          <div className="listing-management-list">{requirements.map((item) => <article className="management-listing" key={item.id}>
            <div><div className="listing-title"><strong>{item.crop}</strong><span className={`status-badge ${item.status}`}>{item.status}</span></div>
              <p>{item.quantity} {item.unit} · {item.targetPrice == null ? "No target price" : `₹${item.targetPrice.toLocaleString("en-IN")} / ${item.unit}`} · {item.location}</p>
              {item.message && <small>{item.message}</small>}
              <small>{new Date(item.createdAt).toLocaleString("en-IN")}</small>
            </div>
            <div className="listing-actions"><button onClick={() => setDemoRequirementStatus(item.id, item.status === "open" ? "closed" : "open")}>{item.status === "open" ? "Close" : "Reopen"}</button></div>
          </article>)}</div>}
      </section>
    </section>
  </main>;
}
