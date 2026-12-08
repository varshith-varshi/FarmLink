"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";

type Recommendation = {
  id: string;
  crop: string;
  variety: string | null;
  quality_grade: string | null;
  quantity: number;
  unit: string;
  price_per_unit: number;
  location: string;
  match_score: number;
  reasons: string[];
  farmer?: { full_name?: string; business_name?: string } | null;
};

export function BuyerRecommendations() {
  const [crop, setCrop] = useState("");
  const [location, setLocation] = useState("");
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState("MT");
  const [maxPrice, setMaxPrice] = useState("");
  const [items, setItems] = useState<Recommendation[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);

  async function search(event?: FormEvent) {
    event?.preventDefault();
    setLoading(true); setError(""); setSearched(true);
    const params = new URLSearchParams();
    if (crop.trim()) params.set("crop", crop.trim());
    if (location.trim()) params.set("location", location.trim());
    if (quantity) params.set("quantity", quantity);
    params.set("unit", unit);
    if (maxPrice) params.set("maxPrice", maxPrice);
    try {
      const response = await fetch(`/api/ai/recommendations?${params.toString()}`, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Unable to generate recommendations.");
      setItems(body.recommendations ?? []);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to generate recommendations.");
    } finally {
      setLoading(false);
    }
  }

  return <main className="management-page">
    <header className="management-header"><div><Link href="/" className="back-link">← Dashboard</Link><p className="eyebrow">BUYER AI MATCHING</p><h1>Recommended produce</h1><p className="muted">Rank active listings against your crop, location, quantity and budget preferences.</p></div><Link className="secondary-button" href="/marketplace">Open full marketplace</Link></header>
    <form className="management-card ai-query-form" onSubmit={search}>
      <label className="form-field"><span>Crop</span><input value={crop} onChange={(event) => setCrop(event.target.value)} placeholder="e.g. Mango"/></label>
      <label className="form-field"><span>Preferred location</span><input value={location} onChange={(event) => setLocation(event.target.value)} placeholder="e.g. Mysore"/></label>
      <label className="form-field"><span>Required quantity</span><input type="number" min="0" value={quantity} onChange={(event) => setQuantity(event.target.value)} placeholder="e.g. 500"/></label>
      <label className="form-field"><span>Quantity unit</span><select value={unit} onChange={(event) => setUnit(event.target.value)}><option value="kg">Kilograms (kg)</option><option value="quintal">Quintal</option><option value="MT">Metric tonnes (MT)</option></select></label>
      <label className="form-field"><span>Maximum price per selected unit (₹)</span><input type="number" min="0" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} placeholder="e.g. 40"/></label>
      <button className="primary-button" disabled={loading}>{loading ? "Matching listings…" : "Generate AI recommendations"}</button>
    </form>
    {error && <div className="notice error">{error}</div>}
    {loading ? <div className="empty-management">Scoring available listings…</div> : !searched ? <div className="management-card empty-management">Enter one or more preferences to receive ranked recommendations.</div> : items.length === 0 ? <div className="management-card empty-management">No active produce listings matched those preferences.</div> : <section className="ai-recommendation-grid">{items.map((item) => <article className="management-card ai-recommendation-card" key={item.id}>
      <div className="ai-match-head"><span className="crop-chip">{item.crop.slice(0, 2).toUpperCase()}</span><strong>{Math.round(item.match_score)} / 100 match</strong></div>
      <h2>{item.crop}{item.variety ? ` · ${item.variety}` : ""}</h2><p>{item.quality_grade ? `Grade ${item.quality_grade} · ` : ""}{item.location}</p>
      <div className="ai-match-facts"><b>{item.quantity} {item.unit}</b><b>₹{Number(item.price_per_unit).toLocaleString("en-IN")} / {item.unit}</b></div>
      <ul>{item.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
      <div className="market-card-footer"><small>{item.farmer?.business_name || item.farmer?.full_name || "FarmLink farmer"}</small><Link className="text-button" href={`/marketplace/${item.id}`}>View listing →</Link></div>
    </article>)}</section>}
    <p className="ai-disclaimer">Recommendations use a transparent multi-factor ranking of current active listings. Scores are relevance indicators, not guarantees of quality, availability or delivery.</p>
  </main>;
}
