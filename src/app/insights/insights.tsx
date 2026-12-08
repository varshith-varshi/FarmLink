"use client";

import { useState } from "react";
import Link from "next/link";

type Forecast = {
  crop: string;
  unit: string;
  model: string;
  machine_learning: boolean;
  history_points: number;
  forecast: Array<{ period: string; predicted_demand: number }>;
  note: string;
};

export function FarmerInsights() {
  const [crop, setCrop] = useState("");
  const [unit, setUnit] = useState("MT");
  const [result, setResult] = useState<Forecast | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function generate() {
    if (!crop.trim()) {
      setError("Enter a crop name to generate a demand forecast.");
      return;
    }
    setLoading(true); setError(""); setResult(null);
    try {
      const params = new URLSearchParams({ crop: crop.trim(), unit });
      const response = await fetch(`/api/ai/forecast?${params.toString()}`, { cache: "no-store" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Unable to generate demand forecast.");
      setResult(body);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Unable to generate demand forecast.");
    } finally {
      setLoading(false);
    }
  }

  const max = Math.max(1, ...(result?.forecast ?? []).map((item) => item.predicted_demand));
  return <main className="management-page">
    <header className="management-header"><div><Link href="/" className="back-link">← Dashboard</Link><p className="eyebrow">FARMER AI INSIGHTS</p><h1>Demand intelligence</h1><p className="muted">Explore likely demand from the quotation activity recorded on FarmLink.</p></div><Link className="secondary-button" href="/listings">Manage listings</Link></header>
    <section className="management-card ai-forecast-controls">
      <label className="form-field"><span>Crop</span><input value={crop} onChange={(event) => setCrop(event.target.value)} placeholder="e.g. Mango" required/></label>
      <label className="form-field"><span>Quantity unit</span><select value={unit} onChange={(event) => setUnit(event.target.value)}><option value="kg">Kilograms (kg)</option><option value="quintal">Quintal</option><option value="MT">Metric tonnes (MT)</option></select></label>
      <button className="primary-button" onClick={() => void generate()} disabled={loading}>{loading ? "Training forecast…" : "Generate 3-month forecast"}</button>
    </section>
    {error && <div className="notice error">{error}</div>}
    {!result && !loading && !error && <div className="management-card empty-management">Generate a forecast to see the next three months of estimated buyer demand.</div>}
    {loading && <div className="management-card empty-management">Analysing quotation history and training the model where enough data exists…</div>}
    {result && <section className="management-card ai-forecast-result">
      <div className="ai-forecast-title"><div><p className="eyebrow">{result.crop || "ALL CROPS"}</p><h2>{result.machine_learning ? "Machine-learning forecast" : "Baseline demand estimate"}</h2></div><span className={result.machine_learning ? "ai-model-badge trained" : "ai-model-badge"}>{result.model}</span></div>
      <p>{result.note}</p><p className="ai-data-note">Training history: {result.history_points} monthly {result.unit} quotation-volume observations for {result.crop}. Quotation quantities are used as a demand-intent proxy, not completed sales.</p>
      <div className="ai-forecast-bars">{result.forecast.map((item) => <div className="ai-forecast-bar-row" key={item.period}><span>{new Date(`${item.period}-01T00:00:00`).toLocaleDateString("en-IN", { month: "short", year: "numeric" })}</span><div className="ai-forecast-track"><i style={{ width: `${Math.max(2, item.predicted_demand / max * 100)}%` }}/></div><strong>{item.predicted_demand.toLocaleString("en-IN", { maximumFractionDigits: 1 })} {result.unit}</strong></div>)}</div>
    </section>}
    <p className="ai-disclaimer">Forecasts are decision-support estimates. Seasonality, crop failures, weather, market rates and off-platform purchases are not fully represented in this early dataset.</p>
  </main>;
}
